import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';

// deleteUserAccount (4i) against the fake Google (spec m4-account-data §1).

// `failTransaction.next` makes the next db.transaction() reject, as a failed delete would.
const { failTransaction } = vi.hoisted(() => ({ failTransaction: { next: false } }));
vi.mock('@/server/db', async (orig) => {
  const real = await orig<typeof import('@/server/db')>();
  const db = new Proxy(real.db, {
    get(target, prop) {
      if (prop === 'transaction' && failTransaction.next) {
        failTransaction.next = false;
        return async () => {
          throw new Error('connection lost');
        };
      }
      return Reflect.get(target, prop);
    },
  });
  return { ...real, db };
});
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { eq, getTableColumns, getTableName, is, sql } = await import('drizzle-orm');
const { PgTable } = await import('drizzle-orm/pg-core');
const { db } = await import('@/server/db');
const schema = await import('@/server/db/schema');
const { googleConnection, session, user, verification } = schema;
const { syncUser } = await import('@/server/google/sync');
const { authFetch, cleanup } = await import('../../../tests/setup/auth-kit');
const { addExercise, addHabit, addSplit, addTicks, addWorkoutWithHeart, m, makeUser, sync } =
  await import('../../../tests/setup/lift-kit');
const { upsertHealthDays } = await import('./activity');
const { deleteUserAccount, getAccountEmail } = await import('./account');

type TestUser = Awaited<ReturnType<typeof makeUser>>;

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});
beforeEach(() => {
  fake.control.clientId = FAKE_CLIENT_ID;
});

/**
 * Every table and the column that names the owner: `user_id` wherever it exists (found from
 * the schema, so a new table cannot be missed), `user.id`, and `verification.value` (Better
 * Auth keeps the user id there for reset tokens).
 */
function ownedTables(): { name: string; column: string }[] {
  const out = [
    { name: 'user', column: 'id' },
    { name: 'verification', column: 'value' },
  ];
  for (const t of Object.values(schema)) {
    if (!is(t, PgTable)) continue;
    if (Object.values(getTableColumns(t)).some((c) => c.name === 'user_id')) {
      out.push({ name: getTableName(t), column: 'user_id' });
    }
  }
  return out;
}

/** Rows per table owned by `userId`. */
async function rowsOf(userId: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const { name, column } of ownedTables()) {
    const [row] = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(name)} where ${sql.identifier(column)} = ${userId}`,
    );
    out[name] = Number(row!.n);
  }
  return out;
}

/** A user with a row in every table, connected to the fake Google and synced. */
async function filledUser(healthUserId: string) {
  const u = await makeUser(ips, userIds);
  const bench = await addExercise(u.userId, 'Bench press');
  await addSplit(u.userId, [{ name: 'Push', exerciseIds: [bench] }]);
  await sync(u, [m.upsert({ exerciseId: bench, date: '2026-01-01', weightG: 60_000, reps: 5 })]);
  const water = await addHabit(u.userId, 'Water');
  await addTicks(u.userId, water, ['2026-01-01']);
  const email = (await getAccountEmail(u.userId))!;
  // A pending reset link: Better Auth stores it with the user id as its value.
  const reset = await authFetch('/request-password-reset', { ip: u.ip, body: { email } });
  expect(reset.status).toBe(200);
  fake.control.healthUserId = healthUserId;
  expect((await connectFlow(u)).location).toBe('/activity?connected=1');
  const grant = fake.refreshTokens().at(-1)!;
  await syncUser(u.userId);
  // Sleep and heart (M6): written directly until the sync reads them.
  await upsertHealthDays(
    u.userId,
    { '2026-01-01': { sleepMin: 420, restingHr: 58, hrvMs: 42 } },
    new Date(),
  );
  await addWorkoutWithHeart(u.userId);
  return { u, email, grant };
}

const expectEveryTableFilled = (rows: Record<string, number>) => {
  for (const [name, n] of Object.entries(rows)) expect(n, name).toBeGreaterThan(0);
};

describe('deleteUserAccount', () => {
  it('covers user, verification and every table with a user_id column', () => {
    const names = ownedTables().map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'user',
        'session',
        'account',
        'profile',
        'lift_set',
        'activity_day',
        'health_day',
        'workout',
        'workout_heart',
      ]),
    );
    expect(names).toHaveLength(new Set(names).size);
  });

  it('revokes the grant and deletes every row of that user and none of another', async () => {
    const a = await filledUser('fake-health-user-a');
    const b = await filledUser('fake-health-user-b');
    const aBefore = await rowsOf(a.u.userId);
    expectEveryTableFilled(aBefore);
    expectEveryTableFilled(await rowsOf(b.u.userId));

    expect(await deleteUserAccount(b.u.userId)).toEqual({ email: b.email });

    expect(fake.isRevoked(b.grant)).toBe(true);
    for (const [name, n] of Object.entries(await rowsOf(b.u.userId))) expect(n, name).toBe(0);
    // A keeps every row and its grant.
    expect(await rowsOf(a.u.userId)).toEqual(aBefore);
    expect(fake.isRevoked(a.grant)).toBe(false);
    expect(await getAccountEmail(b.u.userId)).toBeNull();
  });

  it('still deletes when Google answers the revoke with an error', async () => {
    const a = await filledUser('fake-health-user-1');
    const revoke = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 503 }));
    try {
      await deleteUserAccount(a.u.userId);
    } finally {
      revoke.mockRestore();
    }
    for (const [name, n] of Object.entries(await rowsOf(a.u.userId))) expect(n, name).toBe(0);
    expect(logs.lines).toContain('[google] revoke answered 503');
  });

  it('still deletes when Google cannot be reached', async () => {
    const a = await filledUser('fake-health-user-1');
    const revoke = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('offline'));
    try {
      await deleteUserAccount(a.u.userId);
    } finally {
      revoke.mockRestore();
    }
    for (const [name, n] of Object.entries(await rowsOf(a.u.userId))) expect(n, name).toBe(0);
  });

  it('still deletes when the stored token cannot be decrypted', async () => {
    const u: TestUser = await makeUser(ips, userIds);
    await db.insert(googleConnection).values({
      userId: u.userId,
      healthUserId: 'h',
      scopes: 's',
      refreshTokenEnc: Buffer.from('not a ciphertext at all, too short?'),
      accessTokenEnc: Buffer.from('x'),
      accessExpiresAt: new Date(),
    });
    await deleteUserAccount(u.userId);
    expect(await rowsOf(u.userId)).toMatchObject({ user: 0, google_connection: 0 });
    expect(logs.lines.some((l) => l.startsWith('[fitbit] revoke skipped:'))).toBe(true);
  });

  it('deletes a user without a Google connection; a second call answers null', async () => {
    const u = await makeUser(ips, userIds);
    const sessions = () => db.select().from(session).where(eq(session.userId, u.userId));
    expect(await sessions()).not.toHaveLength(0);
    expect(await deleteUserAccount(u.userId)).toEqual({ email: expect.any(String) });
    expect(await sessions()).toHaveLength(0);
    expect(await db.select().from(user).where(eq(user.id, u.userId))).toHaveLength(0);
    expect(await deleteUserAccount(u.userId)).toBeNull();
  });

  it('two deletes at once: one deletes and revokes, the other answers null', async () => {
    const a = await filledUser('fake-health-user-1');
    const from = fake.calls.length;
    const results = await Promise.all([
      deleteUserAccount(a.u.userId),
      deleteUserAccount(a.u.userId),
    ]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(results.find((r) => r !== null)).toEqual({ email: a.email });
    expect(fake.isRevoked(a.grant)).toBe(true);
    expect(fake.calls.slice(from).filter((c) => c.path === '/revoke')).toHaveLength(1);
    for (const [name, n] of Object.entries(await rowsOf(a.u.userId))) expect(n, name).toBe(0);
  });

  it('a delete that fails revokes nothing and leaves every row', async () => {
    const a = await filledUser('fake-health-user-1');
    const before = await rowsOf(a.u.userId);
    const from = fake.calls.length;
    failTransaction.next = true;
    await expect(deleteUserAccount(a.u.userId)).rejects.toThrow('connection lost');
    expect(fake.calls.slice(from).filter((c) => c.path === '/revoke')).toEqual([]);
    expect(fake.isRevoked(a.grant)).toBe(false);
    expect(await rowsOf(a.u.userId)).toEqual(before);
  });

  it('revokes only after the rows are gone', async () => {
    const a = await filledUser('fake-health-user-1');
    let rowsAtRevoke: number | null = null;
    const realFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input instanceof Request ? input.url : input).endsWith('/revoke')) {
        rowsAtRevoke = (await rowsOf(a.u.userId)).user!;
      }
      return realFetch(input, init);
    });
    try {
      await deleteUserAccount(a.u.userId);
    } finally {
      spy.mockRestore();
    }
    expect(rowsAtRevoke).toBe(0);
    expect(fake.isRevoked(a.grant)).toBe(true);
  });

  it('leaves other users’ reset tokens alone', async () => {
    const a = await filledUser('fake-health-user-1');
    const b = await makeUser(ips, userIds);
    await deleteUserAccount(b.userId);
    const left = await db.select().from(verification).where(eq(verification.value, a.u.userId));
    expect(left).toHaveLength(1);
  });

  it('never logs a token, a code or an email', () => {
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  });
});
