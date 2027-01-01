import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { HEART_SCOPE, SLEEP_SCOPE } from '@/modules/activity/scopes';
import type { ActivityDayValues, HealthDayValues } from '@/modules/activity/types';
import { addDays } from '@/modules/today/dates';
import { db } from '@/server/db';
import { getTodayBootstrap } from '@/server/data/today';
import { activityDay, googleConnection, healthDay, profile } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import {
  ACTIVITY_DAYS,
  average7,
  deleteActivity,
  deleteHealth,
  deleteHealthColumns,
  getActivity,
  getGoogleConnection,
  getGoogleStatus,
  upsertActivityDays,
  upsertHealthDays,
} from './activity';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);

// A fixed clock: 23:30 UTC on Sunday 30 Nov 2025 is 12:30 on Monday 1 Dec in Auckland.
const NOW = new Date('2025-11-30T23:30:00Z');
const SYNCED = new Date('2025-11-30T20:00:00Z');

const v = (
  steps: number | null,
  activeMinutes: number | null = null,
  caloriesKcal: number | null = null,
  distanceM: number | null = null,
): ActivityDayValues => ({ steps, activeMinutes, caloriesKcal, distanceM });

const ACTIVITY_SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';

const NO_HEALTH: HealthDayValues = {
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  restingHr: null,
  hrvMs: null,
};

/** A night as parseSleep gives it: every sleep key, nulls included. */
const night = (sleepMin: number | null, over: Partial<HealthDayValues> = {}) => ({
  sleepMin,
  inBedMin: sleepMin == null ? null : sleepMin + 30,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  ...over,
});

async function healthRows(userId: string) {
  return db.select().from(healthDay).where(eq(healthDay.userId, userId)).orderBy(healthDay.date);
}

async function setProfile(userId: string, set: { timeZone?: string; units?: 'kg' | 'lb' }) {
  await db.update(profile).set(set).where(eq(profile.userId, userId));
}

async function connect(userId: string, over: Partial<typeof googleConnection.$inferInsert> = {}) {
  await db.insert(googleConnection).values({
    userId,
    healthUserId: `health-${userId}`,
    googleEmail: `${userId}@gmail.example`,
    scopes: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
    refreshTokenEnc: Buffer.from('not-a-real-ciphertext-r'),
    accessTokenEnc: Buffer.from('not-a-real-ciphertext-a'),
    accessExpiresAt: new Date('2025-11-30T21:00:00Z'),
    refreshExpiresAt: new Date('2025-12-05T20:00:00Z'),
    lastSyncedAt: SYNCED,
    ...over,
  });
}

describe('getGoogleConnection', () => {
  it('is none with nulls and zero days when there is no row', async () => {
    const u = await user();
    expect(await getGoogleConnection(u.userId)).toEqual({
      status: 'none',
      googleEmail: null,
      lastSyncedAt: null,
      accessEndsAt: null,
      lastError: null,
      syncedDays: { count: 0, first: null, last: null },
      grants: { sleep: false, heart: false },
    });
  });

  it('gives status, dates and synced-day counts, never tokens', async () => {
    const u = await user();
    await connect(u.userId, { status: 'error', lastError: 'rate_limited' });
    await upsertActivityDays(
      u.userId,
      { '2025-11-02': v(10), '2025-11-20': v(20), '2025-11-30': v(null, 0) },
      SYNCED,
    );
    const c = await getGoogleConnection(u.userId);
    expect(c).toEqual({
      status: 'error',
      googleEmail: `${u.userId}@gmail.example`,
      lastSyncedAt: SYNCED.toISOString(),
      accessEndsAt: '2025-12-05T20:00:00.000Z',
      lastError: 'rate_limited',
      syncedDays: { count: 3, first: '2025-11-02', last: '2025-11-30' },
      grants: { sleep: false, heart: false },
    });
    expect(JSON.stringify(c)).not.toMatch(/token|ciphertext/i);
  });

  it('gives the grants from the stored scopes', async () => {
    const u = await user();
    await connect(u.userId, { scopes: `openid ${ACTIVITY_SCOPE} ${SLEEP_SCOPE}` });
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: true, heart: false });
    await db
      .update(googleConnection)
      .set({ scopes: `${HEART_SCOPE} ${ACTIVITY_SCOPE} ${SLEEP_SCOPE}` })
      .where(eq(googleConnection.userId, u.userId));
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: true, heart: true });
    // an expired connection keeps what it was granted
    await db
      .update(googleConnection)
      .set({ status: 'expired', scopes: `${ACTIVITY_SCOPE} ${HEART_SCOPE}` })
      .where(eq(googleConnection.userId, u.userId));
    expect((await getGoogleConnection(u.userId)).grants).toEqual({ sleep: false, heart: true });
  });

  it('counts a date once whether it has activity, health or both', async () => {
    const u = await user();
    await connect(u.userId);
    await upsertActivityDays(u.userId, { '2025-11-10': v(1), '2025-11-12': v(2) }, SYNCED);
    await upsertHealthDays(
      u.userId,
      { '2025-11-08': { restingHr: 60 }, '2025-11-12': night(400), '2025-11-20': { hrvMs: 40 } },
      SYNCED,
    );
    expect((await getGoogleConnection(u.userId)).syncedDays).toEqual({
      count: 4,
      first: '2025-11-08',
      last: '2025-11-20',
    });
  });
});

describe('getGoogleStatus', () => {
  it("is the caller's status only: none, then expired; another user's row never counts", async () => {
    const a = await user();
    const b = await user();
    await connect(b.userId, { status: 'expired' });
    expect(await getGoogleStatus(a.userId)).toBe('none');
    await connect(a.userId);
    expect(await getGoogleStatus(a.userId)).toBe('active');
    await db
      .update(googleConnection)
      .set({ status: 'expired' })
      .where(eq(googleConnection.userId, a.userId));
    expect(await getGoogleStatus(a.userId)).toBe('expired');
  });
});

describe('upsertActivityDays and deleteActivity', () => {
  it('inserts, overwrites all four values (nulls too) and leaves other dates alone', async () => {
    const u = await user();
    await upsertActivityDays(
      u.userId,
      { '2025-11-29': v(5000, 10, 2100, 3800), '2025-11-30': v(100, 0, 900, 50) },
      SYNCED,
    );
    const later = new Date('2025-12-01T03:00:00Z');
    await upsertActivityDays(u.userId, { '2025-11-30': v(8000, 25, null, 6000) }, later);
    await upsertActivityDays(u.userId, {}, later);
    const rows = await db
      .select()
      .from(activityDay)
      .where(eq(activityDay.userId, u.userId))
      .orderBy(activityDay.date);
    expect(rows).toEqual([
      {
        userId: u.userId,
        date: '2025-11-29',
        steps: 5000,
        activeMinutes: 10,
        caloriesKcal: 2100,
        distanceM: 3800,
        syncedAt: SYNCED,
      },
      {
        userId: u.userId,
        date: '2025-11-30',
        steps: 8000,
        activeMinutes: 25,
        caloriesKcal: null,
        distanceM: 6000,
        syncedAt: later,
      },
    ]);
  });

  it('refuses a bad date', async () => {
    const u = await user();
    await expect(upsertActivityDays(u.userId, { '2025-02-30': v(1) }, SYNCED)).rejects.toThrow(
      /bad date/,
    );
  });

  it('deletes only the given user’s days, inside a transaction too', async () => {
    const a = await user();
    const b = await user();
    await upsertActivityDays(a.userId, { '2025-11-29': v(1), '2025-11-30': v(2) }, SYNCED);
    await upsertActivityDays(b.userId, { '2025-11-30': v(3) }, SYNCED);
    expect(await db.transaction((tx) => deleteActivity(b.userId, tx))).toBe(1);
    expect((await getGoogleConnection(b.userId)).syncedDays.count).toBe(0);
    expect((await getGoogleConnection(a.userId)).syncedDays.count).toBe(2);
    expect(await deleteActivity(a.userId)).toBe(2);
    expect((await getGoogleConnection(a.userId)).syncedDays.count).toBe(0);
  });
});

describe('getActivity', () => {
  it('gives 30 dates ending today, oldest first, gaps as null, for a new user', async () => {
    const u = await user();
    const a = await getActivity(u.userId, NOW);
    expect(a.today).toBe('2025-11-30');
    expect(a.units).toBe('kg');
    expect(a.days).toHaveLength(ACTIVITY_DAYS);
    expect(a.days[0].date).toBe('2025-11-01');
    expect(a.days.at(-1)!.date).toBe('2025-11-30');
    for (const [i, d] of a.days.entries()) {
      expect(d).toEqual({
        date: addDays('2025-11-01', i),
        ...v(null),
        ...NO_HEALTH,
        gym: false,
        lifts: [],
      });
    }
    expect(a.avg7).toEqual({ ...v(null), sleepMin: null, restingHr: null, hrvMs: null });
    expect(a.grants).toEqual({ sleep: false, heart: false });
    expect(a.connection.status).toBe('none');
    // integration-env sets no Health trio
    expect(a.enabled).toBe(false);
    expect(a.accessContact).toBe(process.env.FITBIT_ACCESS_CONTACT || null);
  });

  it('places synced values on their dates and leaves the rest null', async () => {
    const u = await user();
    await setProfile(u.userId, { units: 'lb' });
    await connect(u.userId);
    await upsertActivityDays(
      u.userId,
      {
        '2025-10-31': v(99_999), // outside the window
        '2025-11-01': v(1000, 5, 1800, 700),
        '2025-11-15': v(null, 0, 2000, null),
        '2025-11-30': v(4321, 12, 1500, 3000),
        '2025-12-01': v(77_777), // after today
      },
      SYNCED,
    );
    const a = await getActivity(u.userId, NOW);
    expect(a.units).toBe('lb');
    expect(a.connection.status).toBe('active');
    expect(a.connection.syncedDays.count).toBe(5);
    const byDate = Object.fromEntries(a.days.map((d) => [d.date, d]));
    expect(byDate['2025-11-01']).toMatchObject(v(1000, 5, 1800, 700));
    expect(byDate['2025-11-15']).toMatchObject(v(null, 0, 2000, null));
    expect(byDate['2025-11-30']).toMatchObject(v(4321, 12, 1500, 3000));
    expect(byDate['2025-11-02']).toMatchObject(v(null));
    expect(a.days.filter((d) => d.steps != null).map((d) => d.date)).toEqual([
      '2025-11-01',
      '2025-11-30',
    ]);
  });

  it('marks gym days and lift names on the right floating dates across a time-zone edge', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    const squat = await addExercise(u.userId, 'Back squat');
    const pullups = await addExercise(u.userId, 'Pull-ups', { kind: 'bodyweight' });
    const r = await sync(u, [
      m.upsert({ exerciseId: bench, date: '2025-11-01', weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: squat, date: '2025-11-30', weightG: 100_000, reps: 5 }),
      m.upsert({ exerciseId: bench, date: '2025-11-30', weightG: 62_500, reps: 5 }),
      m.upsert({ exerciseId: squat, date: '2025-11-30', weightG: 105_000, reps: 3 }),
      m.upsert({ exerciseId: pullups, date: '2025-12-01', weightG: 0, reps: 8 }),
    ]);
    expect(r.rejected).toEqual([]);

    // UTC: today is Sun 30 Nov; the window is 1–30 Nov.
    const utc = await getActivity(u.userId, NOW);
    expect(utc.today).toBe('2025-11-30');
    expect(utc.days[0]).toMatchObject({ date: '2025-11-01', gym: true, lifts: ['Bench press'] });
    expect(utc.days.at(-1)).toMatchObject({
      date: '2025-11-30',
      gym: true,
      lifts: ['Back squat', 'Bench press'], // in the order first logged, each once
    });
    expect(utc.days.filter((d) => d.gym).map((d) => d.date)).toEqual(['2025-11-01', '2025-11-30']);

    // Auckland: the same instant is Mon 1 Dec; the window is 2 Nov – 1 Dec.
    await setProfile(u.userId, { timeZone: 'Pacific/Auckland' });
    const akl = await getActivity(u.userId, NOW);
    expect(akl.today).toBe('2025-12-01');
    expect(akl.days[0].date).toBe('2025-11-02');
    expect(akl.days.at(-1)).toMatchObject({ date: '2025-12-01', gym: true, lifts: ['Pull-ups'] });
    expect(akl.days.filter((d) => d.gym).map((d) => d.date)).toEqual(['2025-11-30', '2025-12-01']);
  });

  it('averages each metric over its last 7 days with a value', async () => {
    const u = await user();
    const days: Record<string, ActivityDayValues> = {};
    // steps on 10 dates (21–30 Nov): the last 7 are 24–30 Nov = 4000..10000
    for (let i = 0; i < 10; i++) days[addDays('2025-11-21', i)] = v(1000 * (i + 1));
    // active minutes on 3 dates only, one of them 0
    days['2025-11-05'] = { ...v(null), activeMinutes: 0 };
    days['2025-11-21'] = { ...days['2025-11-21'], activeMinutes: 10 };
    days['2025-11-30'] = { ...days['2025-11-30'], activeMinutes: 21 };
    // kcal on 2 dates: 1000 and 1001 → 1000.5 → 1001
    days['2025-11-28'] = { ...days['2025-11-28'], caloriesKcal: 1000 };
    days['2025-11-29'] = { ...days['2025-11-29'], caloriesKcal: 1001 };
    await upsertActivityDays(u.userId, days, SYNCED);
    const a = await getActivity(u.userId, NOW);
    expect(a.avg7).toEqual({
      steps: 7000, // (4000 + … + 10000) / 7
      activeMinutes: 10, // (0 + 10 + 21) / 3 = 10.33
      caloriesKcal: 1001,
      distanceM: null,
      sleepMin: null,
      restingHr: null,
      hrvMs: null,
    });
  });

  it('never shows user B user A’s activity or connection', async () => {
    const a = await user();
    const b = await user();
    await connect(a.userId);
    const bench = await addExercise(a.userId, 'Bench press');
    await sync(a, [m.upsert({ exerciseId: bench, date: '2025-11-30', weightG: 60_000, reps: 5 })]);
    await upsertActivityDays(a.userId, { '2025-11-30': v(9000, 30, 2500, 7000) }, SYNCED);

    const seen = await getActivity(b.userId, NOW);
    expect(seen.connection).toEqual({
      status: 'none',
      googleEmail: null,
      lastSyncedAt: null,
      accessEndsAt: null,
      lastError: null,
      syncedDays: { count: 0, first: null, last: null },
      grants: { sleep: false, heart: false },
    });
    expect(seen.days.every((d) => d.steps == null && !d.gym && d.lifts.length === 0)).toBe(true);
    expect(seen.avg7).toEqual({ ...v(null), sleepMin: null, restingHr: null, hrvMs: null });
    expect(await getGoogleConnection(b.userId)).toEqual(seen.connection);

    // and A still sees its own
    const own = await getActivity(a.userId, NOW);
    expect(own.connection.status).toBe('active');
    expect(own.days.at(-1)).toMatchObject({ steps: 9000, gym: true, lifts: ['Bench press'] });
  });

  it('cascades: deleting the user removes the connection and its days', async () => {
    const u = await user();
    await connect(u.userId);
    await upsertActivityDays(u.userId, { '2025-11-30': v(1) }, SYNCED);
    await cleanup([u.userId], []);
    const left = await db
      .select({ d: activityDay.date })
      .from(activityDay)
      .where(eq(activityDay.userId, u.userId));
    const conn = await db
      .select({ s: googleConnection.status })
      .from(googleConnection)
      .where(eq(googleConnection.userId, u.userId));
    expect(left).toEqual([]);
    expect(conn).toEqual([]);
  });
});

describe('average7', () => {
  it('is null per metric when no day has a value, and looks back past gaps', () => {
    expect(average7([])).toEqual(v(null));
    const days = [v(10), v(null), v(null), v(20)];
    expect(average7(days).steps).toBe(15);
  });
});

describe('upsertHealthDays', () => {
  it('writes only the keys present: sleep and heart updates never null each other', async () => {
    const u = await user();
    await upsertHealthDays(
      u.userId,
      {
        '2025-11-29': night(420, {
          deepMin: 70,
          lightMin: 240,
          remMin: 90,
          awakeMin: 20,
          sleepStart: '2025-11-28T23:05:00.000Z',
          sleepEnd: '2025-11-29T06:35:00.000Z',
        }),
      },
      SYNCED,
    );
    const later = new Date('2025-12-01T03:00:00Z');
    // heart only, on the same date and a new one
    await upsertHealthDays(
      u.userId,
      { '2025-11-29': { restingHr: 58, hrvMs: 41 }, '2025-11-30': { restingHr: 60 } },
      later,
    );
    // HRV alone later: resting HR stays
    await upsertHealthDays(u.userId, { '2025-11-30': { hrvMs: 38 } }, later);
    expect(await healthRows(u.userId)).toEqual([
      {
        userId: u.userId,
        date: '2025-11-29',
        sleepMin: 420,
        inBedMin: 450,
        deepMin: 70,
        lightMin: 240,
        remMin: 90,
        awakeMin: 20,
        sleepStart: new Date('2025-11-28T23:05:00Z'),
        sleepEnd: new Date('2025-11-29T06:35:00Z'),
        restingHr: 58,
        hrvMs: 41,
        syncedAt: later,
      },
      {
        userId: u.userId,
        date: '2025-11-30',
        sleepMin: null,
        inBedMin: null,
        deepMin: null,
        lightMin: null,
        remMin: null,
        awakeMin: null,
        sleepStart: null,
        sleepEnd: null,
        restingHr: 60,
        hrvMs: 38,
        syncedAt: later,
      },
    ]);

    // a new night overwrites every sleep key (nulls too) and leaves the heart values
    await upsertHealthDays(u.userId, { '2025-11-29': night(300) }, later);
    expect((await healthRows(u.userId))[0]).toMatchObject({
      sleepMin: 300,
      inBedMin: 330,
      deepMin: null,
      sleepStart: null,
      restingHr: 58,
      hrvMs: 41,
    });
  });

  it('skips dates with no keys, and refuses a bad date, instant or value', async () => {
    const u = await user();
    await upsertHealthDays(u.userId, {}, SYNCED);
    await upsertHealthDays(u.userId, { '2025-11-29': {} }, SYNCED);
    expect(await healthRows(u.userId)).toEqual([]);
    await expect(
      upsertHealthDays(u.userId, { '2025-02-30': { hrvMs: 1 } }, SYNCED),
    ).rejects.toThrow(/bad date/);
    await expect(
      upsertHealthDays(u.userId, { '2025-11-29': { sleepStart: 'last night' } }, SYNCED),
    ).rejects.toThrow(/bad sleepStart/);
    await expect(
      upsertHealthDays(u.userId, { '2025-11-29': { restingHr: 58.5 } }, SYNCED),
    ).rejects.toThrow(/bad restingHr/);
    await expect(
      upsertHealthDays(u.userId, { '2025-11-29': { sleepMin: -1 } }, SYNCED),
    ).rejects.toThrow(/bad sleepMin/);
    expect(await healthRows(u.userId)).toEqual([]);
  });

  it('never writes another user’s rows', async () => {
    const a = await user();
    const b = await user();
    await upsertHealthDays(a.userId, { '2025-11-29': { restingHr: 55 } }, SYNCED);
    await upsertHealthDays(b.userId, { '2025-11-29': { restingHr: 70 } }, SYNCED);
    expect((await healthRows(a.userId)).map((r) => r.restingHr)).toEqual([55]);
    expect((await healthRows(b.userId)).map((r) => r.restingHr)).toEqual([70]);
  });
});

describe('deleteHealth and deleteHealthColumns', () => {
  it('deleteHealth deletes only the given user’s days, inside a transaction too', async () => {
    const a = await user();
    const b = await user();
    await upsertHealthDays(
      a.userId,
      { '2025-11-29': night(400), '2025-11-30': { hrvMs: 40 } },
      SYNCED,
    );
    await upsertHealthDays(b.userId, { '2025-11-30': night(380) }, SYNCED);
    await upsertActivityDays(b.userId, { '2025-11-30': v(100) }, SYNCED);
    expect(await db.transaction((tx) => deleteHealth(b.userId, tx))).toBe(1);
    expect(await healthRows(b.userId)).toEqual([]);
    // activity is not health
    expect((await getGoogleConnection(b.userId)).syncedDays.count).toBe(1);
    expect(await healthRows(a.userId)).toHaveLength(2);
    expect(await deleteHealth(a.userId)).toBe(2);
    expect(await healthRows(a.userId)).toEqual([]);
  });

  it('nulls one group, deletes rows left empty, and keeps the other group', async () => {
    const a = await user();
    const b = await user();
    const full = (min: number) => ({ ...night(min, { deepMin: 60 }), restingHr: 58, hrvMs: 40 });
    await upsertHealthDays(
      a.userId,
      {
        '2025-11-27': night(400), // sleep only: goes with sleep
        '2025-11-28': full(410), // both: keeps heart
        '2025-11-29': { restingHr: 61 }, // heart only: stays
      },
      SYNCED,
    );
    await upsertHealthDays(b.userId, { '2025-11-28': full(390) }, SYNCED);

    await db.transaction((tx) => deleteHealthColumns(a.userId, 'sleep', tx));
    expect(
      (await healthRows(a.userId)).map((r) => [
        r.date,
        r.sleepMin,
        r.deepMin,
        r.restingHr,
        r.hrvMs,
      ]),
    ).toEqual([
      ['2025-11-28', null, null, 58, 40],
      ['2025-11-29', null, null, 61, null],
    ]);
    expect((await healthRows(a.userId))[0]).toMatchObject({
      ...NO_HEALTH,
      restingHr: 58,
      hrvMs: 40,
    });

    await deleteHealthColumns(a.userId, 'heart');
    expect(await healthRows(a.userId)).toEqual([]);

    // B is untouched
    expect(await healthRows(b.userId)).toEqual([
      expect.objectContaining({ sleepMin: 390, deepMin: 60, restingHr: 58, hrvMs: 40 }),
    ]);
    await deleteHealthColumns(b.userId, 'heart');
    expect(await healthRows(b.userId)).toEqual([
      expect.objectContaining({ sleepMin: 390, deepMin: 60, restingHr: null, hrvMs: null }),
    ]);
  });
});

describe('getActivity: sleep and heart', () => {
  it('places health values on their dates with gaps as null, and the grants', async () => {
    const u = await user();
    await connect(u.userId, { scopes: `${ACTIVITY_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}` });
    await upsertActivityDays(u.userId, { '2025-11-30': v(4321) }, SYNCED);
    await upsertHealthDays(
      u.userId,
      {
        '2025-10-31': { restingHr: 99 }, // outside the window
        '2025-11-15': { restingHr: 57 },
        '2025-11-30': {
          ...night(432, {
            deepMin: 78,
            lightMin: 231,
            remMin: 103,
            awakeMin: 41,
            sleepStart: '2025-11-29T23:10:00Z',
            sleepEnd: '2025-11-30T07:12:00Z',
          }),
          restingHr: 58,
          hrvMs: 42,
        },
        '2025-12-01': { restingHr: 77 }, // after today
      },
      SYNCED,
    );
    const a = await getActivity(u.userId, NOW);
    expect(a.grants).toEqual({ sleep: true, heart: true });
    expect(a.connection.grants).toEqual(a.grants);
    expect(a.connection.syncedDays.count).toBe(4);
    const byDate = Object.fromEntries(a.days.map((d) => [d.date, d]));
    expect(byDate['2025-11-30']).toEqual({
      date: '2025-11-30',
      ...v(4321),
      sleepMin: 432,
      inBedMin: 462,
      deepMin: 78,
      lightMin: 231,
      remMin: 103,
      awakeMin: 41,
      sleepStart: '2025-11-29T23:10:00.000Z',
      sleepEnd: '2025-11-30T07:12:00.000Z',
      restingHr: 58,
      hrvMs: 42,
      gym: false,
      lifts: [],
    });
    expect(byDate['2025-11-15']).toMatchObject({ ...NO_HEALTH, restingHr: 57, steps: null });
    expect(byDate['2025-11-14']).toMatchObject(NO_HEALTH);
    expect(a.days.filter((d) => d.restingHr != null).map((d) => d.date)).toEqual([
      '2025-11-15',
      '2025-11-30',
    ]);
  });

  it('averages sleep, resting HR and HRV each over its own last 7 days with a value', async () => {
    const u = await user();
    const days: Record<string, Partial<HealthDayValues>> = {};
    // sleep on 9 nights (22–30 Nov), 400..480: the last 7 are 420..480 → 450
    for (let i = 0; i < 9; i++) days[addDays('2025-11-22', i)] = night(400 + 10 * i);
    // resting HR on 3 dates, far apart: 55, 56, 58 → 56.33 → 56
    days['2025-11-02'] = { restingHr: 55 };
    days['2025-11-10'] = { ...days['2025-11-10'], restingHr: 56 };
    days['2025-11-25'] = { ...days['2025-11-25'], restingHr: 58 };
    // HRV on 2 dates: 40 and 41 → 40.5 → 41
    days['2025-11-29'] = { ...days['2025-11-29'], hrvMs: 40 };
    days['2025-11-30'] = { ...days['2025-11-30'], hrvMs: 41 };
    await upsertHealthDays(u.userId, days, SYNCED);
    const a = await getActivity(u.userId, NOW);
    expect(a.avg7).toEqual({
      ...v(null),
      sleepMin: 450,
      restingHr: 56,
      hrvMs: 41,
    });
    // not connected: no grants, but stored days still read
    expect(a.grants).toEqual({ sleep: false, heart: false });
  });

  it('works out Ready to train from the 30 nights before today, and only what is allowed', async () => {
    const u = await user();
    await connect(u.userId, { scopes: `${ACTIVITY_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}` });
    // The earliest night that counts is one day before the chart's first: 14 nights with it.
    const nights = [
      '2025-10-31',
      ...Array.from({ length: 13 }, (_, i) => addDays('2025-11-17', i)),
    ];
    const days: Record<string, Partial<HealthDayValues>> = {
      '2025-10-30': { sleepMin: 60, restingHr: 99, hrvMs: 5 }, // too old
      '2025-11-30': { sleepMin: 340, restingHr: 57, hrvMs: 31 },
    };
    for (const d of nights) days[d] = { sleepMin: 430, restingHr: 57, hrvMs: 42 };
    await upsertHealthDays(u.userId, days, SYNCED);

    const a = await getActivity(u.userId, NOW);
    expect(a.ready).toMatchObject({ state: 'ready', word: 'below', basedOn: 14 });
    expect(a.days[0].date).toBe('2025-11-01');
    // the same answer as Today's card
    expect((await getTodayBootstrap(u.userId, '2025-11-30', NOW)).ready).toEqual(a.ready);

    // another user with the same access sees none of these nights
    const other = await user();
    await connect(other.userId, { scopes: `${ACTIVITY_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}` });
    expect((await getActivity(other.userId, NOW)).ready).toMatchObject({
      state: 'history',
      nights: 0,
    });

    // heart only: sleep is not looked at
    await db
      .update(googleConnection)
      .set({ scopes: `${ACTIVITY_SCOPE} ${HEART_SCOPE}` })
      .where(eq(googleConnection.userId, u.userId));
    const heart = (await getActivity(u.userId, NOW)).ready;
    expect(heart?.state === 'ready' && heart.metrics.map((x) => x.key)).toEqual(['hrv', 'rhr']);

    // neither: none
    await db
      .update(googleConnection)
      .set({ scopes: ACTIVITY_SCOPE })
      .where(eq(googleConnection.userId, u.userId));
    expect((await getActivity(u.userId, NOW)).ready).toBeNull();
  });

  it('never shows user B user A’s health days or grants', async () => {
    const a = await user();
    const b = await user();
    await connect(a.userId, { scopes: `${ACTIVITY_SCOPE} ${SLEEP_SCOPE} ${HEART_SCOPE}` });
    await connect(b.userId);
    await upsertHealthDays(
      a.userId,
      { '2025-11-30': { ...night(420), restingHr: 58, hrvMs: 42 } },
      SYNCED,
    );

    const seen = await getActivity(b.userId, NOW);
    expect(seen.grants).toEqual({ sleep: false, heart: false });
    expect(seen.connection.grants).toEqual({ sleep: false, heart: false });
    expect(seen.connection.syncedDays.count).toBe(0);
    for (const d of seen.days) expect(d).toMatchObject(NO_HEALTH);
    expect(seen.avg7).toMatchObject({ sleepMin: null, restingHr: null, hrvMs: null });
    expect(await healthRows(b.userId)).toEqual([]);

    const own = await getActivity(a.userId, NOW);
    expect(own.grants).toEqual({ sleep: true, heart: true });
    expect(own.days.at(-1)).toMatchObject({ sleepMin: 420, restingHr: 58, hrvMs: 42 });
  });

  it('cascades: deleting the user removes the health days', async () => {
    const u = await user();
    await upsertHealthDays(u.userId, { '2025-11-30': night(400) }, SYNCED);
    await cleanup([u.userId], []);
    expect(await healthRows(u.userId)).toEqual([]);
  });
});
