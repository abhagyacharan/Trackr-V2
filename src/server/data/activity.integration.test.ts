import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import type { ActivityDayValues } from '@/modules/activity/types';
import { addDays } from '@/modules/today/dates';
import { db } from '@/server/db';
import { activityDay, googleConnection, profile } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import {
  ACTIVITY_DAYS,
  average7,
  deleteActivity,
  getActivity,
  getGoogleConnection,
  getGoogleStatus,
  upsertActivityDays,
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
    });
    expect(JSON.stringify(c)).not.toMatch(/token|ciphertext/i);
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
      expect(d).toEqual({ date: addDays('2025-11-01', i), ...v(null), gym: false, lifts: [] });
    }
    expect(a.avg7).toEqual(v(null));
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
    });
    expect(seen.days.every((d) => d.steps == null && !d.gym && d.lifts.length === 0)).toBe(true);
    expect(seen.avg7).toEqual(v(null));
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
