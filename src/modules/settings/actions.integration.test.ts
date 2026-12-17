import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureConsole, SECRET_PATTERNS } from '../../../tests/fake-google/kit';

// updatePreferences and deleteAccount (4a, 4i; spec m4-account-data "Frozen contracts").
const logs = captureConsole();

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
const { revalidatePath, jar } = vi.hoisted(() => {
  type Set = { name: string; value: string; options: Record<string, unknown> };
  const store = {
    incoming: [] as { name: string; value: string }[],
    sets: [] as Set[],
  };
  return {
    revalidatePath: vi.fn(),
    jar: {
      store,
      getAll: () => store.incoming,
      set: (name: string, value: string, options: Record<string, unknown> = {}) => {
        store.sets.push({ name, value, options });
      },
    },
  };
});
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('next/headers', async (orig) => ({
  ...(await orig<typeof import('next/headers')>()),
  cookies: async () => jar,
}));
vi.mock('@/server/email', async (orig) => {
  const real = await orig<typeof import('@/server/email')>();
  return { ...real, sendEmail: vi.fn(real.sendEmail) };
});

const { eq } = await import('drizzle-orm');
const { GUARD_ERRORS } = await import('@/lib/action-errors');
const { db } = await import('@/server/db');
const { googleConnection, profile, user } = await import('@/server/db/schema');
const { clearOutbox, getOutbox, sendEmail } = await import('@/server/email');
const { nextNightly } = await import('@/server/google/sync');
const { acting } = await import('../../../tests/setup/action-kit');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { addExercise, makeUser } = await import('../../../tests/setup/lift-kit');
const { SETTINGS_ERRORS } = await import('./schema');
const { deleteAccount, updatePreferences } = await import('./actions');

type TestUser = Awaited<ReturnType<typeof makeUser>>;

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
});
beforeEach(() => {
  revalidatePath.mockClear();
  jar.store.incoming = [];
  jar.store.sets = [];
  clearOutbox();
});

const profileOf = async (userId: string) =>
  (await db.select().from(profile).where(eq(profile.userId, userId)))[0]!;
const emailOf = async (userId: string) =>
  (await db.select({ email: user.email }).from(user).where(eq(user.id, userId)))[0]?.email;

describe('updatePreferences', () => {
  it('refuses a signed-out caller', async () => {
    acting.user = null;
    expect(await updatePreferences({ units: 'lb' })).toEqual({
      ok: false,
      error: GUARD_ERRORS.unauthenticated,
    });
  });

  it('refuses nothing to change, a bad zone, bad units and days outside 1..7', async () => {
    acting.user = await makeUser(ips, userIds);
    const bad = { ok: false, error: GUARD_ERRORS.invalidInput };
    expect(await updatePreferences({})).toEqual(bad);
    expect(await updatePreferences({ timeZone: 'Mars/Olympus' })).toEqual(bad);
    // @ts-expect-error units are kg or lb
    expect(await updatePreferences({ units: 'st' })).toEqual(bad);
    expect(await updatePreferences({ daysPerWeek: 0 })).toEqual(bad);
    expect(await updatePreferences({ daysPerWeek: 8 })).toEqual(bad);
    expect(await updatePreferences({ daysPerWeek: 3.5 })).toEqual(bad);
    expect(await profileOf(acting.user.userId)).toMatchObject({
      units: 'kg',
      timeZone: 'UTC',
      daysPerWeek: null,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('saves each field alone or together and revalidates the screens that show them', async () => {
    acting.user = await makeUser(ips, userIds);
    expect(await updatePreferences({ units: 'lb' })).toEqual({
      ok: true,
      data: { units: 'lb', timeZone: 'UTC', daysPerWeek: null },
    });
    expect(await updatePreferences({ daysPerWeek: 4 })).toEqual({
      ok: true,
      data: { units: 'lb', timeZone: 'UTC', daysPerWeek: 4 },
    });
    expect(
      await updatePreferences({ units: 'kg', timeZone: 'Europe/London', daysPerWeek: 7 }),
    ).toEqual({ ok: true, data: { units: 'kg', timeZone: 'Europe/London', daysPerWeek: 7 } });
    for (const path of ['/settings', '/today', '/progress', '/activity']) {
      expect(revalidatePath).toHaveBeenCalledWith(path);
    }
  });

  it('changes only the signed-in user’s profile', async () => {
    const a = await makeUser(ips, userIds);
    const b = await makeUser(ips, userIds);
    acting.user = b;
    // @ts-expect-error a client cannot name a user: extra keys are ignored
    expect(await updatePreferences({ units: 'lb', userId: a.userId })).toMatchObject({ ok: true });
    expect((await profileOf(a.userId)).units).toBe('kg');
    expect((await profileOf(b.userId)).units).toBe('lb');
  });

  describe('a new time zone and the Fitbit nightly sync', () => {
    const FAR = new Date('2030-01-01T00:00:00Z');

    async function connected(u: TestUser, set: Partial<typeof googleConnection.$inferInsert>) {
      await db.insert(googleConnection).values({
        userId: u.userId,
        healthUserId: 'h',
        scopes: 's',
        refreshTokenEnc: Buffer.from('r'),
        accessTokenEnc: Buffer.from('a'),
        accessExpiresAt: new Date(),
        lastSyncedAt: new Date(),
        nextSyncAt: FAR,
        ...set,
      });
    }
    const nextSyncOf = async (userId: string) =>
      (
        await db
          .select({ at: googleConnection.nextSyncAt })
          .from(googleConnection)
          .where(eq(googleConnection.userId, userId))
      )[0]!.at;

    it('moves an active connection to the next 03:00 in the new zone', async () => {
      acting.user = await makeUser(ips, userIds);
      await connected(acting.user, {});
      const before = new Date();
      expect(await updatePreferences({ timeZone: 'Asia/Tokyo' })).toMatchObject({ ok: true });
      const at = await nextSyncOf(acting.user.userId);
      expect([
        nextNightly('Asia/Tokyo', before).getTime(),
        nextNightly('Asia/Tokyo', new Date()).getTime(),
      ]).toContain(at.getTime());
      // 03:00 in Tokyo is 18:00Z.
      expect(at.getUTCHours()).toBe(18);
    });

    it('wakes when access ends if that is sooner', async () => {
      acting.user = await makeUser(ips, userIds);
      const ends = new Date(Date.now() + 60_000);
      await connected(acting.user, { refreshExpiresAt: ends });
      await updatePreferences({ timeZone: 'Asia/Tokyo' });
      expect((await nextSyncOf(acting.user.userId)).getTime()).toBe(ends.getTime());
    });

    it('leaves it when the zone is the same, the connection is not active, or a retry waits', async () => {
      const cases: Partial<typeof googleConnection.$inferInsert>[] = [
        { status: 'expired' },
        { status: 'error', lastError: 'no_fitbit' },
        { lastError: 'rate_limited' },
        { lastSyncedAt: null },
      ];
      for (const set of cases) {
        acting.user = await makeUser(ips, userIds);
        await connected(acting.user, set);
        await updatePreferences({ timeZone: 'Asia/Tokyo' });
        expect(await nextSyncOf(acting.user.userId), JSON.stringify(set)).toEqual(FAR);
      }
      acting.user = await makeUser(ips, userIds);
      await connected(acting.user, {});
      await updatePreferences({ timeZone: 'UTC', units: 'lb' });
      expect(await nextSyncOf(acting.user.userId)).toEqual(FAR);
    });

    it('never moves another user’s connection', async () => {
      const a = await makeUser(ips, userIds);
      await connected(a, {});
      acting.user = await makeUser(ips, userIds);
      await updatePreferences({ timeZone: 'Asia/Tokyo' });
      expect(await nextSyncOf(a.userId)).toEqual(FAR);
    });
  });
});

describe('deleteAccount', () => {
  /** Who got the account-deleted email (sign-up's verification email is in the outbox too). */
  const deletedMails = () =>
    getOutbox()
      .filter((m) => m.subject === 'Your Trackr account is deleted')
      .map((m) => m.to);
  const deleted = { ok: true, data: { redirectTo: '/?deleted=1' } };
  const mismatch = { ok: false, error: SETTINGS_ERRORS.emailMismatch };

  it('refuses a signed-out caller', async () => {
    acting.user = null;
    expect(await deleteAccount({ confirmEmail: 'a@example.com' })).toEqual({
      ok: false,
      error: GUARD_ERRORS.unauthenticated,
    });
  });

  it('refuses an email that is not the account’s, and deletes nothing', async () => {
    acting.user = await makeUser(ips, userIds);
    expect(await deleteAccount({ confirmEmail: 'someone@example.com' })).toEqual(mismatch);
    expect(await deleteAccount({ confirmEmail: '' })).toEqual(mismatch);
    expect(await emailOf(acting.user.userId)).toBeDefined();
    expect(jar.store.sets).toEqual([]);
    expect(deletedMails()).toEqual([]);
  });

  it('deletes the account on its email (trimmed, any case), clears cookies, sends the email', async () => {
    const u = await makeUser(ips, userIds);
    acting.user = u;
    await addExercise(u.userId, 'Bench press');
    const email = (await emailOf(u.userId))!;
    jar.store.incoming = [
      { name: 'better-auth.session_token', value: 'x' },
      { name: 'better-auth.session_data.0', value: 'y' },
      { name: 'trackr_tz', value: 'UTC' },
    ];

    expect(await deleteAccount({ confirmEmail: `  ${email.toUpperCase()} ` })).toEqual(deleted);

    expect(await emailOf(u.userId)).toBeUndefined();
    const cleared = jar.store.sets.map((s) => s.name).sort();
    expect(cleared).toEqual(
      expect.arrayContaining([
        'better-auth.session_token',
        'better-auth.session_data.0',
        '__Secure-better-auth.session_token',
        '__Secure-better-auth.session_data',
      ]),
    );
    expect(cleared).not.toContain('trackr_tz');
    for (const s of jar.store.sets) {
      expect(s.value).toBe('');
      expect(s.options).toMatchObject({ maxAge: 0, path: '/' });
      expect(s.options.secure).toBe(s.name.startsWith('__Secure-'));
    }
    expect(deletedMails()).toEqual([email]);
  });

  it('user B cannot delete user A, even with A’s email', async () => {
    const a = await makeUser(ips, userIds);
    const b = await makeUser(ips, userIds);
    acting.user = b;
    const aEmail = (await emailOf(a.userId))!;
    expect(await deleteAccount({ confirmEmail: aEmail })).toEqual(mismatch);
    // @ts-expect-error a client cannot name a user: extra keys are ignored
    expect(await deleteAccount({ confirmEmail: aEmail, userId: a.userId })).toEqual(mismatch);
    expect(await emailOf(a.userId)).toBe(aEmail);
    expect(await emailOf(b.userId)).toBeDefined();
  });

  it('still answers deleted when the confirmation email cannot be sent', async () => {
    acting.user = await makeUser(ips, userIds);
    const email = (await emailOf(acting.user.userId))!;
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error(`[email] Resend refused for ${email}`));
    expect(await deleteAccount({ confirmEmail: email })).toEqual(deleted);
    expect(await emailOf(acting.user.userId)).toBeUndefined();
    expect(logs.lines).toContain('[account] deleted-account email not sent: Error');
  });

  it('allows 3 attempts an hour per user', async () => {
    acting.user = await makeUser(ips, userIds);
    const email = (await emailOf(acting.user.userId))!;
    for (let i = 0; i < 3; i++) {
      expect(await deleteAccount({ confirmEmail: 'wrong@example.com' })).toEqual(mismatch);
    }
    expect(await deleteAccount({ confirmEmail: email })).toEqual({
      ok: false,
      error: GUARD_ERRORS.rateLimited,
    });
    expect(await emailOf(acting.user.userId)).toBe(email);
    // Another user has their own 3.
    acting.user = await makeUser(ips, userIds);
    expect(await deleteAccount({ confirmEmail: 'wrong@example.com' })).toEqual(mismatch);
  });

  it('never logs an email', () => {
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  });
});
