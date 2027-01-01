import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  fakeRowCount,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';

// disconnectGoogle (4g) against the fake Google (spec m3-activity §2).
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

vi.mock('@/server/auth/session', async () => {
  const { sessionUser } = await import('../../../tests/setup/action-kit');
  return { getUser: async () => sessionUser() };
});
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath }));

const { eq } = await import('drizzle-orm');
const { GUARD_ERRORS } = await import('@/lib/action-errors');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, healthDay } = await import('@/server/db/schema');
const { syncUser } = await import('@/server/google/sync');
const { acting } = await import('../../../tests/setup/action-kit');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { addWorkoutWithHeart, makeUser, workoutCounts } =
  await import('../../../tests/setup/lift-kit');
const { disconnectGoogle } = await import('./actions');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});
beforeEach(() => {
  fake.control.healthUserId = 'fake-health-user-1';
  fake.control.clientId = FAKE_CLIENT_ID;
});

/** A user connected through the real routes and synced (30 days). Returns the grant. */
async function connectedAndSynced(healthUserId = 'fake-health-user-1') {
  const u = await makeUser(ips, userIds);
  fake.control.healthUserId = healthUserId;
  expect((await connectFlow(u)).location).toBe('/activity?connected=1');
  const grant = fake.refreshTokens().at(-1)!;
  await syncUser(u.userId);
  return { u, grant };
}

const connectionOf = async (userId: string) =>
  (await db.select().from(googleConnection).where(eq(googleConnection.userId, userId)))[0];
const dayCount = async (userId: string) =>
  (await db.select().from(activityDay).where(eq(activityDay.userId, userId))).length;
const healthCount = async (userId: string) =>
  (await db.select().from(healthDay).where(eq(healthDay.userId, userId))).length;

describe('disconnectGoogle', () => {
  it('refuses a signed-out caller', async () => {
    acting.user = null;
    expect(await disconnectGoogle({})).toEqual({ ok: false, error: GUARD_ERRORS.unauthenticated });
  });

  it('revokes the grant and deletes the connection, every activity_day and health_day of that user only', async () => {
    const a = await connectedAndSynced('fake-health-user-a');
    const b = await connectedAndSynced('fake-health-user-b');
    expect(await dayCount(a.u.userId)).toBe(fakeRowCount('fake-health-user-a'));
    expect(await dayCount(b.u.userId)).toBe(fakeRowCount('fake-health-user-b'));
    expect(await healthCount(a.u.userId)).toBeGreaterThan(0);
    const healthB = await healthCount(b.u.userId);
    expect(healthB).toBeGreaterThan(0);
    await addWorkoutWithHeart(a.u.userId);
    await addWorkoutWithHeart(b.u.userId);

    acting.user = a.u;
    expect(await disconnectGoogle({})).toEqual({ ok: true, data: {} });
    expect(fake.isRevoked(a.grant)).toBe(true);
    expect(await connectionOf(a.u.userId)).toBeUndefined();
    expect(await dayCount(a.u.userId)).toBe(0);
    expect(await healthCount(a.u.userId)).toBe(0);
    // The workout stays; its heart rate came from Google.
    expect(await workoutCounts(a.u.userId)).toEqual({ workouts: 1, hearts: 0 });
    expect(revalidatePath).toHaveBeenCalledWith('/settings/google');

    // B untouched.
    expect(fake.isRevoked(b.grant)).toBe(false);
    expect((await connectionOf(b.u.userId)).status).toBe('active');
    expect(await dayCount(b.u.userId)).toBe(fakeRowCount('fake-health-user-b'));
    expect(await healthCount(b.u.userId)).toBe(healthB);
    expect(await workoutCounts(b.u.userId)).toEqual({ workouts: 1, hearts: 1 });

    // Idempotent.
    expect(await disconnectGoogle({})).toEqual({ ok: true, data: {} });
  });

  it('user B’s session cannot disconnect user A', async () => {
    const a = await connectedAndSynced();
    const b = await makeUser(ips, userIds);
    acting.user = b;
    expect(await disconnectGoogle({})).toEqual({ ok: true, data: {} });
    // @ts-expect-error a client cannot name a user: extra keys are ignored
    expect(await disconnectGoogle({ userId: a.u.userId })).toEqual({ ok: true, data: {} });
    expect(fake.isRevoked(a.grant)).toBe(false);
    expect((await connectionOf(a.u.userId)).status).toBe('active');
    expect(await dayCount(a.u.userId)).toBe(fakeRowCount());
    expect(await healthCount(a.u.userId)).toBeGreaterThan(0);
  });

  it('still deletes everything when Google cannot be reached to revoke', async () => {
    const a = await connectedAndSynced();
    acting.user = a.u;
    const url = process.env.GOOGLE_TOKEN_URL;
    // The revoke answers an error: the local delete goes ahead.
    const revoke = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 503 }));
    try {
      expect(await disconnectGoogle({})).toEqual({ ok: true, data: {} });
    } finally {
      revoke.mockRestore();
    }
    expect(url).toBe(fake.url);
    expect(await connectionOf(a.u.userId)).toBeUndefined();
    expect(await dayCount(a.u.userId)).toBe(0);
    expect(await healthCount(a.u.userId)).toBe(0);
    expect(logs.lines.some((l) => l === '[google] revoke answered 503')).toBe(true);
  });

  it('never logs a token, a code or an email', () => {
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  });
});
