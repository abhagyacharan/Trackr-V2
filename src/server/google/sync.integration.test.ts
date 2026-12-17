import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';
import { fakeDay } from '../../../tests/fake-google/server.mjs';

// syncUser against the fake Google (spec m3-activity §2).
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { asc, eq } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, profile } = await import('@/server/db/schema');
const { addDays, todayIn } = await import('@/modules/today/dates');
const { BACKOFF_MS, nextNightly, syncUser } = await import('./sync');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { makeUser } = await import('../../../tests/setup/lift-kit');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});
beforeEach(() => {
  fake.reset();
  fake.control.clientId = FAKE_CLIENT_ID;
});

/** A signed-up user connected through the real routes (not synced yet). */
async function connected() {
  const u = await makeUser(ips, userIds);
  const { location } = await connectFlow(u);
  expect(location).toBe('/activity?connected=1');
  return u;
}

const connectionOf = async (userId: string) =>
  (await db.select().from(googleConnection).where(eq(googleConnection.userId, userId)))[0];
const setConnection = (userId: string, set: Partial<typeof googleConnection.$inferInsert>) =>
  db.update(googleConnection).set(set).where(eq(googleConnection.userId, userId));
const daysOf = (userId: string) =>
  db
    .select({
      date: activityDay.date,
      steps: activityDay.steps,
      activeMinutes: activityDay.activeMinutes,
      caloriesKcal: activityDay.caloriesKcal,
      distanceM: activityDay.distanceM,
    })
    .from(activityDay)
    .where(eq(activityDay.userId, userId))
    .orderBy(asc(activityDay.date));
const rollupCalls = (from = 0) => fake.calls.slice(from).filter((c) => c.type);
const tokenCalls = (from = 0) => fake.calls.slice(from).filter((c) => c.path === '/token');

describe('syncUser', () => {
  it('first sync: the last 30 days in 14-day windows, values as Google gave them', async () => {
    const u = await connected();
    const now = new Date();
    const today = todayIn('UTC', now);
    const result = await syncUser(u.userId, { now });
    expect(result).toEqual({ status: 'active', lastSyncedAt: now.toISOString(), error: null });

    const calls = rollupCalls();
    expect(calls).toHaveLength(12);
    const windows = [...new Set(calls.map((c) => `${c.start}..${c.end}`))];
    expect(windows).toEqual([
      `${addDays(today, -29)}..${addDays(today, -15)}`,
      `${addDays(today, -15)}..${addDays(today, -1)}`,
      `${addDays(today, -1)}..${addDays(today, 1)}`,
    ]);
    for (const w of windows) {
      expect(
        calls
          .filter((c) => `${c.start}..${c.end}` === w)
          .map((c) => c.type)
          .sort(),
      ).toEqual(['active-minutes', 'distance', 'steps', 'total-calories']);
    }

    const days = await daysOf(u.userId);
    expect(days).toHaveLength(30);
    for (const d of days) {
      const { steps, activeMinutes, caloriesKcal, distanceM } = fakeDay(
        'fake-health-user-1',
        d.date,
      );
      expect(d, d.date).toEqual({ date: d.date, steps, activeMinutes, caloriesKcal, distanceM });
    }
    // Days Google left out are null, never 0.
    expect(days.some((d) => d.steps == null && d.caloriesKcal != null)).toBe(true);

    const row = await connectionOf(u.userId);
    expect(row.lastSyncedAt).toEqual(now);
    expect(row.nextSyncAt).toEqual(nextNightly('UTC', now));
    expect(row.lastError).toBeNull();
  });

  it('a recent last sync fetches yesterday and today only; one over 14 days old fetches 30', async () => {
    const u = await connected();
    await syncUser(u.userId);
    const today = todayIn('UTC');

    let from = fake.calls.length;
    await syncUser(u.userId);
    expect(rollupCalls(from).map((c) => `${c.start}..${c.end}`)).toEqual(
      Array(4).fill(`${addDays(today, -1)}..${addDays(today, 1)}`),
    );

    await setConnection(u.userId, { lastSyncedAt: new Date(Date.now() - 15 * 86_400_000) });
    from = fake.calls.length;
    await syncUser(u.userId);
    expect(rollupCalls(from)).toHaveLength(12);
  });

  it('schedules the next 03:00 in the profile’s time zone', async () => {
    const u = await connected();
    await db.update(profile).set({ timeZone: 'Asia/Kolkata' }).where(eq(profile.userId, u.userId));
    const now = new Date('2026-12-17T20:00:00Z'); // 01:30 on the 18th in Kolkata
    await syncUser(u.userId, { now });
    expect((await connectionOf(u.userId)).nextSyncAt).toEqual(new Date('2026-12-17T21:30:00Z'));
  });

  it('refreshes an access token that expires within 60 s, then syncs', async () => {
    fake.control.accessExpiresIn = 30;
    const u = await connected();
    fake.control.accessExpiresIn = 3599;
    const before = await connectionOf(u.userId);
    const from = fake.calls.length;
    const result = await syncUser(u.userId);
    expect(result.status).toBe('active');
    expect(result.error).toBeNull();
    expect(tokenCalls(from).map((c) => c.grantType)).toEqual(['refresh_token']);
    const after = await connectionOf(u.userId);
    expect(after.accessTokenEnc.equals(before.accessTokenEnc)).toBe(false);
    expect(after.accessExpiresAt.getTime()).toBeGreaterThan(Date.now() + 3_000_000);
    // Google did not restate when access ends on refresh: the stored end stays.
    expect(after.refreshExpiresAt).toEqual(before.refreshExpiresAt);
    expect((await daysOf(u.userId)).length).toBe(30);
  });

  it('does not refresh a token with more than 60 s left', async () => {
    const u = await connected();
    const from = fake.calls.length;
    await syncUser(u.userId);
    expect(tokenCalls(from)).toEqual([]);
  });

  it('invalid_grant on refresh → expired; the days stay', async () => {
    const u = await connected();
    await syncUser(u.userId);
    await setConnection(u.userId, { accessExpiresAt: new Date(Date.now() - 1000) });
    fake.control.refreshError = 'invalid_grant';
    const from = fake.calls.length;
    const result = await syncUser(u.userId);
    expect(result.status).toBe('expired');
    expect(rollupCalls(from)).toEqual([]);
    expect((await connectionOf(u.userId)).status).toBe('expired');
    expect((await daysOf(u.userId)).length).toBe(30);

    // Expired stays expired without calling Google again.
    const again = fake.calls.length;
    expect((await syncUser(u.userId)).status).toBe('expired');
    expect(fake.calls.length).toBe(again);
  });

  it('refresh_expires_at passed → expired without calling Google', async () => {
    const u = await connected();
    await setConnection(u.userId, {
      refreshExpiresAt: new Date(Date.now() - 1000),
      accessExpiresAt: new Date(Date.now() - 1000),
    });
    const from = fake.calls.length;
    const result = await syncUser(u.userId);
    expect(result).toEqual({ status: 'expired', lastSyncedAt: null, error: null });
    expect(fake.calls.length).toBe(from);
  });

  it('wakes up when access ends if that comes before 03:00', async () => {
    const u = await connected();
    const now = new Date('2026-12-17T10:00:00Z');
    const ends = new Date('2026-12-17T18:00:00Z');
    await setConnection(u.userId, { refreshExpiresAt: ends });
    await syncUser(u.userId, { now });
    expect((await connectionOf(u.userId)).nextSyncAt).toEqual(ends);
  });

  it.each([
    [429, 'rate_limited'],
    [503, 'google_5xx'],
  ] as const)(
    'HTTP %i → keeps the data, last_error %s, retries no sooner than 15 min',
    async (status, code) => {
      const u = await connected();
      await syncUser(u.userId);
      const synced = await connectionOf(u.userId);
      fake.control.healthStatus = status;
      const now = new Date();
      const result = await syncUser(u.userId, { now });
      expect(result).toEqual({
        status: 'active',
        lastSyncedAt: synced.lastSyncedAt!.toISOString(),
        error: code,
      });
      const row = await connectionOf(u.userId);
      expect(row.lastError).toBe(code);
      expect(row.nextSyncAt.getTime()).toBeGreaterThanOrEqual(now.getTime() + BACKOFF_MS);
      expect(row.nextSyncAt.getTime()).toBeLessThanOrEqual(now.getTime() + BACKOFF_MS + 5 * 60_000);
      expect((await daysOf(u.userId)).length).toBe(30);

      // The next good run clears the error.
      fake.control.healthStatus = null;
      expect((await syncUser(u.userId)).error).toBeNull();
    },
  );

  it('a Google account that lost its Fitbit link → status error, no_fitbit', async () => {
    const u = await connected();
    fake.control.linked = false;
    expect(await syncUser(u.userId)).toMatchObject({ status: 'error', error: 'no_fitbit' });
  });

  it('a token that does not decrypt (another user’s row) → status error, token', async () => {
    const a = await connected();
    const b = await connected();
    const rowA = await connectionOf(a.userId);
    await setConnection(b.userId, { accessTokenEnc: rowA.accessTokenEnc });
    const from = fake.calls.length;
    expect(await syncUser(b.userId)).toMatchObject({ status: 'error', error: 'token' });
    expect(fake.calls.length).toBe(from);
  });

  it('answers status none for a user without a connection', async () => {
    const u = await makeUser(ips, userIds);
    expect(await syncUser(u.userId)).toEqual({ status: 'none', lastSyncedAt: null, error: null });
  });

  it('never logs a token, a code or an email', () => {
    expect(logs.lines.some((l) => l.startsWith('[env]'))).toBe(true);
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  });
});
