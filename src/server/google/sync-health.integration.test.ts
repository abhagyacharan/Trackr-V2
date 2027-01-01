import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  captureConsole,
  connectFlow,
  FAKE_CLIENT_ID,
  fakeRowCount,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';
import { fakeHealthDay } from '../../../tests/fake-google/server.mjs';

// M6 sleep and heart in syncUser against the fake Google (spec m6-sleep-heart §1, §3).
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { asc, eq } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, healthDay } = await import('@/server/db/schema');
const { addDays, todayIn } = await import('@/modules/today/dates');
const { HEART_SCOPE, SLEEP_SCOPE } = await import('@/modules/activity/scopes');
const { HEALTH_SCOPE } = await import('./oauth');
const { nextNightly, syncUser } = await import('./sync');
const { getActivity } = await import('@/server/data/activity');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { addWorkoutWithHeart, makeUser, workoutCounts } =
  await import('../../../tests/setup/lift-kit');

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

const ALL = `${HEALTH_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}`;

/** A signed-up user connected through the real routes, leaving `withhold` unticked. */
async function connected(withhold: ('sleep' | 'heart')[] = []) {
  const u = await makeUser(ips, userIds);
  fake.control.withhold = withhold;
  try {
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
  } finally {
    fake.control.withhold = [];
  }
  return u;
}

const connectionOf = async (userId: string) =>
  (await db.select().from(googleConnection).where(eq(googleConnection.userId, userId)))[0];

type Row = {
  date: string;
  sleepMin: number | null;
  inBedMin: number | null;
  deepMin: number | null;
  lightMin: number | null;
  remMin: number | null;
  awakeMin: number | null;
  sleepStart: string | null;
  sleepEnd: string | null;
  restingHr: number | null;
  hrvMs: number | null;
};

const healthOf = async (userId: string): Promise<Row[]> =>
  (
    await db
      .select()
      .from(healthDay)
      .where(eq(healthDay.userId, userId))
      .orderBy(asc(healthDay.date))
  ).map((r) => ({
    date: r.date,
    sleepMin: r.sleepMin,
    inBedMin: r.inBedMin,
    deepMin: r.deepMin,
    lightMin: r.lightMin,
    remMin: r.remMin,
    awakeMin: r.awakeMin,
    sleepStart: r.sleepStart?.toISOString() ?? null,
    sleepEnd: r.sleepEnd?.toISOString() ?? null,
    restingHr: r.restingHr,
    hrvMs: r.hrvMs,
  }));

const activityCount = async (userId: string) =>
  (await db.select().from(activityDay).where(eq(activityDay.userId, userId))).length;

const NO_SLEEP = {
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
};

/** The health_day rows a 30-day sync ending `today` should store for the groups read. */
function expectedRows(
  groups: { sleep: boolean; heart: boolean },
  today = todayIn('UTC'),
  healthUserId = 'fake-health-user-1',
): Row[] {
  const out: Row[] = [];
  for (let i = 29; i >= 0; i--) {
    const date = addDays(today, -i);
    const d = fakeHealthDay(healthUserId, date);
    const row: Row = {
      date,
      ...(groups.sleep && d.sleep ? d.sleep : NO_SLEEP),
      restingHr: groups.heart ? d.restingHr : null,
      hrvMs: groups.heart ? d.hrvMs : null,
    };
    if (Object.entries(row).some(([k, v]) => k !== 'date' && v != null)) out.push(row);
  }
  return out;
}

const healthCalls = (from = 0) => fake.calls.slice(from).filter((c) => c.dataType);
const typesCalled = (from = 0) => [...new Set(healthCalls(from).map((c) => c.dataType))].sort();

describe('syncUser: sleep and heart', () => {
  it('all three scopes: the first sync fills health_day (main sleep by wake date, no naps)', async () => {
    const u = await connected();
    expect((await connectionOf(u.userId)).scopes).toBe(ALL);
    const today = todayIn('UTC');
    const result = await syncUser(u.userId);
    expect(result).toMatchObject({ status: 'active', error: null });

    const rows = await healthOf(u.userId);
    expect(rows).toEqual(expectedRows({ sleep: true, heart: true }, today));
    expect(await activityCount(u.userId)).toBe(fakeRowCount());

    // The fixture has what the test claims: a night with a nap the same day (the nap's
    // 200 minutes did not replace the night), a nap-only day (no night), gaps in both heart values.
    const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
    const fixture = days.map((date) => ({ date, ...fakeHealthDay('fake-health-user-1', date) }));
    const napAndNight = fixture.find((d) => d.nap && d.sleep)!;
    expect(rows.find((r) => r.date === napAndNight.date)!.sleepMin).toBe(
      napAndNight.sleep!.sleepMin,
    );
    const napOnly = fixture.find((d) => d.nap && !d.sleep)!;
    expect(rows.find((r) => r.date === napOnly.date)?.sleepMin ?? null).toBeNull();
    expect(fixture.some((d) => d.restingHr == null)).toBe(true);
    expect(fixture.some((d) => d.hrvMs == null)).toBe(true);
    // HRV comes with a fraction and is stored rounded.
    const hrv = fixture.find((d) => d.hrvMs != null)!;
    expect(hrv.hrvRaw).not.toBe(hrv.hrvMs);
    expect(rows.find((r) => r.date === hrv.date)!.hrvMs).toBe(hrv.hrvMs);

    // How each type was read: per 14-day window, sleep with reconcile (pageSize 25, on the civil
    // end time), the daily types with list (on the date).
    const windows = [
      [addDays(today, -29), addDays(today, -15)],
      [addDays(today, -15), addDays(today, -1)],
      [addDays(today, -1), addDays(today, 1)],
    ];
    const sleep = healthCalls().filter((c) => c.dataType === 'sleep');
    expect(sleep.map((c) => [c.path, c.method, c.filter, c.pageSize])).toEqual(
      windows.map(([s, e]) => [
        '/v4/users/me/dataTypes/sleep/dataPoints:reconcile',
        'GET',
        `sleep.interval.civil_end_time >= "${s}" AND sleep.interval.civil_end_time < "${e}"`,
        '25',
      ]),
    );
    const rhr = healthCalls().filter((c) => c.dataType === 'daily-resting-heart-rate');
    expect(rhr.map((c) => [c.path, c.method, c.filter])).toEqual(
      windows.map(([s, e]) => [
        '/v4/users/me/dataTypes/daily-resting-heart-rate/dataPoints',
        'GET',
        `daily_resting_heart_rate.date >= "${s}" AND daily_resting_heart_rate.date < "${e}"`,
      ]),
    );
    const hrvCalls = healthCalls().filter((c) => c.dataType === 'daily-heart-rate-variability');
    expect(hrvCalls.map((c) => c.filter)).toEqual(
      windows.map(
        ([s, e]) =>
          `daily_heart_rate_variability.date >= "${s}" AND daily_heart_rate_variability.date < "${e}"`,
      ),
    );

    // getActivity reads them back, with both grants.
    const activity = await getActivity(u.userId);
    expect(activity.grants).toEqual({ sleep: true, heart: true });
    expect(activity.connection.grants).toEqual({ sleep: true, heart: true });
  });

  it('follows nextPageToken, and picks a night’s main sleep across pages', async () => {
    const u = await connected();
    fake.control.maxPageSize = 1;
    await syncUser(u.userId);
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: true }));
    expect(healthCalls().filter((c) => c.pageToken).length).toBeGreaterThan(30);
  });

  it('activity only: no sleep or heart calls, no health rows, grants false', async () => {
    const u = await connected(['sleep', 'heart']);
    expect((await connectionOf(u.userId)).scopes).toBe(HEALTH_SCOPE);
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(healthCalls()).toEqual([]);
    expect(await healthOf(u.userId)).toEqual([]);
    expect(await activityCount(u.userId)).toBe(fakeRowCount());
    expect((await getActivity(u.userId)).grants).toEqual({ sleep: false, heart: false });
  });

  it('sleep withheld, heart granted: heart only', async () => {
    const u = await connected(['sleep']);
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(typesCalled()).toEqual(['daily-heart-rate-variability', 'daily-resting-heart-rate']);
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: false, heart: true }));
    expect((await getActivity(u.userId)).grants).toEqual({ sleep: false, heart: true });
  });

  it('heart withheld, sleep granted: sleep only', async () => {
    const u = await connected(['heart']);
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(typesCalled()).toEqual(['sleep']);
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: false }));
    expect((await getActivity(u.userId)).grants).toEqual({ sleep: true, heart: false });
  });

  it.each([
    ['sleep', { sleep: false, heart: true }, SLEEP_SCOPE],
    ['heart', { sleep: true, heart: false }, HEART_SCOPE],
  ] as const)(
    '%s withdrawn at Google after connect: 403 → scope dropped, its columns cleared, the rest kept',
    async (group, left, scope) => {
      const u = await connected();
      await syncUser(u.userId);
      const synced = await connectionOf(u.userId);
      const other = (await getActivity(u.userId)).days;
      expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: true }));

      await addWorkoutWithHeart(u.userId);
      fake.control.withdrawn = [group];
      const now = new Date(Date.now() + 60_000);
      const from = fake.calls.length;
      // The sync is not failed: status active, no error, last sync moves on.
      expect(await syncUser(u.userId, { now })).toEqual({
        status: 'active',
        lastSyncedAt: now.toISOString(),
        error: null,
      });
      expect(healthCalls(from).some((c) => c.status === 403)).toBe(true);
      const row = await connectionOf(u.userId);
      expect(row.scopes).toBe(
        ALL.split(' ')
          .filter((s) => s !== scope)
          .join(' '),
      );
      expect(row.lastSyncedAt).toEqual(now);
      expect(row.lastError).toBeNull();
      expect(row.nextSyncAt.getTime()).toBeGreaterThan(synced.nextSyncAt.getTime() - 1);
      expect(await healthOf(u.userId)).toEqual(expectedRows(left));
      // Heart withdrawn: the workout's heart rate goes too; the workout always stays.
      expect(await workoutCounts(u.userId)).toEqual({ workouts: 1, hearts: left.heart ? 1 : 0 });
      expect(await activityCount(u.userId)).toBe(fakeRowCount());
      expect((await getActivity(u.userId)).grants).toEqual(left);
      // Activity days are the same as before.
      expect((await getActivity(u.userId)).days.map((d) => d.steps)).toEqual(
        other.map((d) => d.steps),
      );

      // The next sync does not ask for the withdrawn type again.
      const next = fake.calls.length;
      await syncUser(u.userId, { now: new Date(Date.now() + 120_000) });
      const withdrawnTypes =
        group === 'sleep'
          ? ['sleep']
          : ['daily-resting-heart-rate', 'daily-heart-rate-variability'];
      expect(healthCalls(next).filter((c) => withdrawnTypes.includes(c.dataType!))).toEqual([]);
    },
  );

  it('a health response that does not parse: activity and heart stored, sync not failed', async () => {
    const u = await connected();
    fake.control.brokenHealth = 'sleep';
    const now = new Date();
    expect(await syncUser(u.userId, { now })).toEqual({
      status: 'active',
      lastSyncedAt: now.toISOString(),
      error: null,
    });
    expect(await activityCount(u.userId)).toBe(fakeRowCount());
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: false, heart: true }));
    const row = await connectionOf(u.userId);
    expect(row.scopes).toBe(ALL); // not a withdrawal
    expect(row.nextSyncAt).toEqual(nextNightly('UTC', now));
    expect(logs.lines).toContain('[fitbit] sync: sleep read failed (parse)');
  });

  it('a sleep read that fails later keeps the stored nights; the next run fetches them again', async () => {
    const u = await connected();
    await syncUser(u.userId);
    const before = await healthOf(u.userId);
    fake.control.brokenHealth = 'sleep';
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(await healthOf(u.userId)).toEqual(before);
    fake.control.brokenHealth = null;
    const from = fake.calls.length;
    await syncUser(u.userId);
    const today = todayIn('UTC');
    expect(
      healthCalls(from)
        .filter((c) => c.dataType === 'sleep')
        .map((c) => c.start),
    ).toEqual([addDays(today, -1)]);
    expect(await healthOf(u.userId)).toEqual(before);
  });

  it('a 403 that is not a missing scope (SERVICE_DISABLED on HRV) keeps the scope and every value', async () => {
    const u = await connected();
    await syncUser(u.userId);
    const before = await healthOf(u.userId);
    fake.control.healthForbidden = {
      type: 'daily-heart-rate-variability',
      reason: 'SERVICE_DISABLED',
    };
    const now = new Date(Date.now() + 60_000);
    expect(await syncUser(u.userId, { now })).toEqual({
      status: 'active',
      lastSyncedAt: now.toISOString(),
      error: null,
    });
    expect(healthCalls().some((c) => c.status === 403)).toBe(true);
    expect((await connectionOf(u.userId)).scopes).toBe(ALL);
    expect(await healthOf(u.userId)).toEqual(before);
    expect((await getActivity(u.userId)).grants).toEqual({ sleep: true, heart: true });
    expect(logs.lines).toContain('[fitbit] sync: heart read failed (forbidden)');
  });

  it('a refresh whose scope no longer lists sleep drops sleep before reading it', async () => {
    const u = await connected();
    await syncUser(u.userId);
    await db
      .update(googleConnection)
      .set({ accessExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(googleConnection.userId, u.userId));
    fake.control.withdrawn = ['sleep'];
    const from = fake.calls.length;
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(fake.calls.slice(from).some((c) => c.grantType === 'refresh_token')).toBe(true);
    expect(healthCalls(from).filter((c) => c.dataType === 'sleep')).toEqual([]);
    expect((await connectionOf(u.userId)).scopes).toBe(`${HEALTH_SCOPE} ${HEART_SCOPE}`);
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: false, heart: true }));
  });

  it('a night (and heart values) Google no longer returns in the window are cleared', async () => {
    const u = await connected();
    await syncUser(u.userId);
    const today = todayIn('UTC');
    // A date in the next run's window (yesterday, today) with a night and both heart values,
    // and one outside it.
    const inWindow = [addDays(today, -1), today];
    const rows = await healthOf(u.userId);
    const gone = rows.find((r) => inWindow.includes(r.date))!;
    expect(gone).toBeDefined();
    const outside = rows.find((r) => r.date < addDays(today, -1))!;
    fake.control.missingHealthDates = [gone.date, outside.date];
    await syncUser(u.userId);
    const after = await healthOf(u.userId);
    expect(after.find((r) => r.date === gone.date)).toBeUndefined();
    expect(after.find((r) => r.date === outside.date)).toEqual(outside);
    expect(after.filter((r) => r.date !== gone.date)).toEqual(
      rows.filter((r) => r.date !== gone.date),
    );
  });

  it('heart only: a date gone from the heart reads is removed, and days with one heart value keep it', async () => {
    const u = await connected(['sleep']);
    await syncUser(u.userId);
    const today = todayIn('UTC');
    // Sleep is not granted: a date with no value of a granted group goes; heart-only rows stay.
    const rows = await healthOf(u.userId);
    expect(rows.every((r) => r.sleepMin == null)).toBe(true);
    fake.control.missingHealthDates = [today];
    await syncUser(u.userId);
    expect(await healthOf(u.userId)).toEqual(rows.filter((r) => r.date !== today));
    // The fixture has days with only one heart value; they kept it through both syncs.
    expect(rows.some((r) => (r.restingHr == null) !== (r.hrvMs == null))).toBe(true);
  });

  it('the same account gains sleep: last sync reset, the next sync fetches 30 days of sleep', async () => {
    const u = await connected(['sleep']);
    await syncUser(u.userId);
    expect((await connectionOf(u.userId)).lastSyncedAt).not.toBeNull();
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    expect((await connectionOf(u.userId)).lastSyncedAt).toBeNull();
    const from = fake.calls.length;
    await syncUser(u.userId);
    const today = todayIn('UTC');
    expect(
      healthCalls(from)
        .filter((c) => c.dataType === 'sleep')
        .map((c) => `${c.start}..${c.end}`),
    ).toEqual([
      `${addDays(today, -29)}..${addDays(today, -15)}`,
      `${addDays(today, -15)}..${addDays(today, -1)}`,
      `${addDays(today, -1)}..${addDays(today, 1)}`,
    ]);
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: true }));
  });

  it('points of an unknown shape are skipped and counted in the log, values never', async () => {
    const u = await connected();
    fake.control.junkHealthPoints = true;
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: true }));
    // One per response: 3 sleep windows; 3 windows × 2 heart types.
    expect(logs.lines).toContain('[fitbit] sleep: 3 points skipped');
    expect(logs.lines).toContain('[fitbit] heart: 6 points skipped');
  });

  it('a 429 on the health reads keeps the M3 behaviour: nothing new stored, backoff', async () => {
    const u = await connected();
    await syncUser(u.userId);
    const before = await healthOf(u.userId);
    fake.control.healthStatus = 429;
    expect(await syncUser(u.userId)).toMatchObject({ error: 'rate_limited' });
    expect(await healthOf(u.userId)).toEqual(before);
    expect((await connectionOf(u.userId)).scopes).toBe(ALL);
  });

  it('an access token refused by the health reads is refreshed once, then the sync stands', async () => {
    const u = await connected();
    // The stored access token is unknown to the fake: every call answers 401 until a refresh.
    await db
      .update(googleConnection)
      .set({
        accessTokenEnc: (await import('./token-cipher')).encryptToken('fake-access-0', u.userId),
      })
      .where(eq(googleConnection.userId, u.userId));
    expect(await syncUser(u.userId)).toMatchObject({ status: 'active', error: null });
    expect(await healthOf(u.userId)).toEqual(expectedRows({ sleep: true, heart: true }));
  });

  it('another user’s sync never touches this user’s health days', async () => {
    const a = await connected();
    await syncUser(a.userId);
    const rowsA = await healthOf(a.userId);
    const b = await connected(['sleep', 'heart']);
    fake.control.withdrawn = ['sleep', 'heart'];
    await syncUser(b.userId);
    expect(await healthOf(a.userId)).toEqual(rowsA);
    expect((await connectionOf(a.userId)).scopes).toBe(ALL);
  });

  it('never logs a token, a code, an email, or a sleep or heart value', () => {
    expect(logs.lines.some((l) => l.startsWith('[env]'))).toBe(true);
    expect(logs.lines).toContain('[fitbit] sync: sleep read failed (parse)');
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
    // App lines carry names and codes only: no number but an HTTP status, no instant, no field.
    const app = logs.lines.filter((l) => /^\[(fitbit|google|activity)\]/.test(l));
    for (const l of app) {
      const counts = l.replace(/^\[fitbit\] (sleep|heart): \d+ points skipped$/, '');
      expect(counts.replace(/\b[45]\d\d\b/g, ''), l).not.toMatch(/\d/);
      expect(l).not.toMatch(/dataPoints|beatsPerMinute|sleep\.|minutesAsleep|restingHr|hrvMs/);
    }
  });
});
