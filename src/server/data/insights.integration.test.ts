import { afterAll, describe, expect, it } from 'vitest';
import { addDays } from '@/modules/today/dates';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db';
import { activityDay, googleConnection, healthDay, liftSet } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import { getLift, getProgress } from './progress';
import { getTodayBootstrap } from './today';

// M7 insights read through the three data functions (spec m7-insights, wp2).

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));
const user = () => makeUser(ips, userIds);

// 12:00 UTC on 30 Nov 2025: today is 2025-11-30 in the default zone (UTC).
const NOW = new Date('2025-11-30T12:00:00Z');
const TODAY = '2025-11-30';

const ACTIVITY = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
const SLEEP = 'https://www.googleapis.com/auth/googlehealth.sleep.readonly';
const HEART =
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';

async function connect(userId: string, scopes: string[]) {
  await db.insert(googleConnection).values({
    userId,
    healthUserId: `health-${userId}`,
    googleEmail: `${userId}@gmail.example`,
    scopes: scopes.join(' '),
    refreshTokenEnc: Buffer.from('r'),
    accessTokenEnc: Buffer.from('a'),
    accessExpiresAt: new Date('2025-11-30T21:00:00Z'),
    refreshExpiresAt: new Date('2025-12-05T20:00:00Z'),
    lastSyncedAt: NOW,
  });
}

type Day = { sleepMin?: number | null; hrvMs?: number | null; restingHr?: number | null };
async function seedHealth(userId: string, rows: Record<string, Day>) {
  const values = Object.entries(rows).map(([date, d]) => ({
    userId,
    date,
    sleepMin: d.sleepMin ?? null,
    hrvMs: d.hrvMs ?? null,
    restingHr: d.restingHr ?? null,
    syncedAt: NOW,
  }));
  if (values.length) await db.insert(healthDay).values(values);
}

/** `n` days ending the day before `end`, each with the same values. */
function nights(end: string, n: number, d: Day): Record<string, Day> {
  const out: Record<string, Day> = {};
  for (let i = 1; i <= n; i++) out[addDays(end, -i)] = d;
  return out;
}

describe('getTodayBootstrap ready', () => {
  it('is null without a Google connection and without the sleep or heart grant', async () => {
    const none = await user();
    await seedHealth(none.userId, { ...nights(TODAY, 20, { sleepMin: 420 }) }); // stale rows, no grant
    expect((await getTodayBootstrap(none.userId, TODAY, NOW)).ready).toBeNull();

    const activityOnly = await user();
    await connect(activityOnly.userId, [ACTIVITY]);
    await seedHealth(activityOnly.userId, { ...nights(TODAY, 20, { sleepMin: 420 }) });
    expect((await getTodayBootstrap(activityOnly.userId, TODAY, NOW)).ready).toBeNull();
  });

  it('says history under 14 nights, waiting without today, ready with a word', async () => {
    const hist = await user();
    await connect(hist.userId, [ACTIVITY, SLEEP, HEART]);
    await seedHealth(hist.userId, nights(TODAY, 9, { sleepMin: 420, hrvMs: 40, restingHr: 60 }));
    expect((await getTodayBootstrap(hist.userId, TODAY, NOW)).ready).toEqual({
      state: 'history',
      nights: 9,
      need: 14,
    });

    const wait = await user();
    await connect(wait.userId, [ACTIVITY, SLEEP, HEART]);
    await seedHealth(wait.userId, nights(TODAY, 20, { sleepMin: 420, hrvMs: 40, restingHr: 60 }));
    expect((await getTodayBootstrap(wait.userId, TODAY, NOW)).ready).toEqual({
      state: 'waiting',
      keys: ['sleep', 'hrv', 'rhr'],
    });

    const rdy = await user();
    await connect(rdy.userId, [ACTIVITY, SLEEP, HEART]);
    await seedHealth(rdy.userId, {
      ...nights(TODAY, 20, { sleepMin: 420, hrvMs: 40, restingHr: 60 }),
      [TODAY]: { sleepMin: 300, hrvMs: 40, restingHr: 60 },
    });
    const ready = (await getTodayBootstrap(rdy.userId, TODAY, NOW)).ready;
    expect(ready).toMatchObject({ state: 'ready', word: 'below', basedOn: 20 });
    if (ready?.state !== 'ready') throw new Error('not ready');
    const sleep = ready.metrics.find((x) => x.key === 'sleep')!;
    expect(sleep).toMatchObject({ today: 300, normal: 420, side: 'worse' });
    expect(sleep.strip).toHaveLength(14);
    expect(ready.metrics.find((x) => x.key === 'hrv')).toMatchObject({ today: 40, side: 'normal' });
  });

  it('with only the sleep grant, heart is left out even when rows have it', async () => {
    const u = await user();
    await connect(u.userId, [ACTIVITY, SLEEP]);
    await seedHealth(u.userId, {
      ...nights(TODAY, 20, { sleepMin: 420, hrvMs: 40, restingHr: 60 }),
      [TODAY]: { sleepMin: 480, hrvMs: 10, restingHr: 90 },
    });
    const ready = (await getTodayBootstrap(u.userId, TODAY, NOW)).ready;
    if (ready?.state !== 'ready') throw new Error('not ready');
    expect(ready.word).toBe('well');
    expect(ready.metrics.map((x) => x.key)).toEqual(['sleep']);
  });

  it('with only the heart grant: no sleep row, and it waits for the heart readings', async () => {
    const u = await user();
    await connect(u.userId, [ACTIVITY, HEART]);
    await seedHealth(u.userId, {
      ...nights(TODAY, 20, { sleepMin: 420, hrvMs: 40, restingHr: 60 }),
      [TODAY]: { sleepMin: 300 }, // sleep synced, heart not yet
    });
    expect((await getTodayBootstrap(u.userId, TODAY, NOW)).ready).toEqual({
      state: 'waiting',
      keys: ['hrv', 'rhr'],
    });
    await db
      .update(healthDay)
      .set({ hrvMs: 40, restingHr: 60 })
      .where(eq(healthDay.userId, u.userId));
    const ready = (await getTodayBootstrap(u.userId, TODAY, NOW)).ready;
    if (ready?.state !== 'ready') throw new Error('not ready');
    expect(ready.metrics.map((x) => x.key)).toEqual(['hrv', 'rhr']);
    expect(ready.word).toBe('normal'); // the short night is not counted
  });
});

/** A stalled bench: a heavy day long ago, then four lighter days in the last 21 days. */
async function stalledBench(u: Awaited<ReturnType<typeof user>>) {
  const bench = await addExercise(u.userId, 'Bench press');
  const r = await sync(u, [
    m.upsert({ exerciseId: bench, date: '2025-10-21', weightG: 100_000, reps: 5 }),
    ...['2025-11-10', '2025-11-13', '2025-11-17', '2025-11-20'].map((date) =>
      m.upsert({ exerciseId: bench, date, weightG: 80_000, reps: 5 }),
    ),
  ]);
  expect(r.rejected).toEqual([]);
  return bench;
}

describe('getLift insights and getProgress stalledSince', () => {
  it('stall carries the training and Fitbit differences; stalledSince is the last PR date', async () => {
    const u = await user();
    await connect(u.userId, [ACTIVITY, SLEEP, HEART]);
    const bench = await stalledBench(u);
    // prev window 2025-10-20..11-09 sleeps 8 h, the last 21 days 6 h 40.
    const health: Record<string, Day> = {};
    for (let i = 0; i < 42; i++) health[addDays(TODAY, -i)] = { sleepMin: i < 21 ? 400 : 480 };
    await seedHealth(u.userId, health);
    await db.insert(activityDay).values(
      Array.from({ length: 42 }, (_, i) => ({
        userId: u.userId,
        date: addDays(TODAY, -i),
        steps: 8000,
        syncedAt: NOW,
      })),
    );

    const lift = await getLift(u.userId, bench, '3m', null, NOW);
    const stall = lift!.insights.stall!;
    expect(stall.fitbit).toBe(true);
    expect(stall.lastPr?.date).toBe('2025-10-21');
    expect(stall.window.to).toBe(TODAY);
    expect(stall.changed.find((r) => r.key === 'sleep')).toEqual({
      key: 'sleep',
      before: 480,
      now: 400,
    });
    expect(stall.same).toContain('steps');

    const p = await getProgress(u.userId, NOW);
    expect(p.lifts.find((l) => l.id === bench)!.stalledSince).toBe('2025-10-21');

    // A history page (cursor set) computes no insights: the client keeps the first page's.
    const page2 = await getLift(u.userId, bench, '3m', '2025-11-13', NOW);
    expect(page2!.history.map((h) => h.date)).toEqual(['2025-11-10', '2025-10-21']);
    expect(page2!.insights).toEqual({ stall: null, sleep: null });
  });

  it('without the Google connection the stall is training only; a lift with a PR has none', async () => {
    const u = await user();
    const bench = await stalledBench(u);
    const stall = (await getLift(u.userId, bench, '3m', null, NOW))!.insights.stall!;
    expect(stall.fitbit).toBe(false);
    expect(stall.changed.every((r) => r.key === 'sessions' || r.key === 'reps')).toBe(true);
    expect((await getProgress(u.userId, NOW)).lifts[0]!.stalledSince).toBe('2025-10-21');

    const squat = await addExercise(u.userId, 'Squat');
    await sync(u, [m.upsert({ exerciseId: squat, date: '2025-11-28', weightG: 100_000, reps: 5 })]);
    const l = await getLift(u.userId, squat, '3m', null, NOW);
    expect(l!.insights).toEqual({ stall: null, sleep: null });
    expect(
      (await getProgress(u.userId, NOW)).lifts.find((x) => x.id === squat)!.stalledSince,
    ).toBeNull();
  });

  it('a stalled lift with no PR ever uses its first logged date', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    // The server always flags a first day, so wipe the flags to get a lift with no PR ever.
    await sync(u, [
      m.upsert({ exerciseId: bench, date: '2025-10-21', weightG: 100_000, reps: 5 }),
      ...['2025-11-10', '2025-11-13', '2025-11-17', '2025-11-20'].map((date) =>
        m.upsert({ exerciseId: bench, date, weightG: 80_000, reps: 5 }),
      ),
    ]);
    await db.update(liftSet).set({ prKind: null }).where(eq(liftSet.userId, u.userId));
    const lift = await getLift(u.userId, bench, '3m', null, NOW);
    expect(lift!.insights.stall!.lastPr).toBeNull();
    expect((await getProgress(u.userId, NOW)).lifts[0]!.stalledSince).toBe('2025-10-21');
  });

  it('sleep and this lift: shown with the sleep grant, null without it', async () => {
    const u = await user();
    await connect(u.userId, [ACTIVITY, SLEEP]);
    const bench = await addExercise(u.userId, 'Bench press');
    const dates = Array.from({ length: 20 }, (_, i) => addDays('2025-11-01', i));
    await sync(
      u,
      dates.map((date, i) =>
        m.upsert({ exerciseId: bench, date, weightG: 60_000 + i * 1000, reps: 5 }),
      ),
    );
    // Health only for the lift's days, which are outside the 42-day stall window's start.
    await seedHealth(
      u.userId,
      Object.fromEntries(dates.map((d, i) => [d, { sleepMin: i % 2 ? 480 : 360 }])),
    );
    const lift = await getLift(u.userId, bench, '3m', null, NOW);
    expect(lift!.insights.sleep).toMatchObject({ state: 'shown', basedOn: 15 });

    const heartOnly = await user();
    await connect(heartOnly.userId, [ACTIVITY, HEART]);
    const b2 = await addExercise(heartOnly.userId, 'Bench press');
    await sync(
      heartOnly,
      dates.map((date, i) =>
        m.upsert({ exerciseId: b2, date, weightG: 60_000 + i * 1000, reps: 5 }),
      ),
    );
    await seedHealth(
      heartOnly.userId,
      Object.fromEntries(dates.map((d, i) => [d, { sleepMin: i % 2 ? 480 : 360 }])),
    );
    expect((await getLift(heartOnly.userId, b2, '3m', null, NOW))!.insights.sleep).toBeNull();
  });
});

describe('user B never sees user A health or lift insights', () => {
  it('through getTodayBootstrap, getLift and getProgress', async () => {
    const a = await user();
    await connect(a.userId, [ACTIVITY, SLEEP, HEART]);
    const bench = await stalledBench(a);
    const health: Record<string, Day> = {};
    for (let i = 0; i < 42; i++) {
      health[addDays(TODAY, -i)] = { sleepMin: i < 21 ? 400 : 480, hrvMs: 40, restingHr: 60 };
    }
    await seedHealth(a.userId, health);
    expect((await getTodayBootstrap(a.userId, TODAY, NOW)).ready).toMatchObject({ state: 'ready' });

    const b = await user();
    await connect(b.userId, [ACTIVITY, SLEEP, HEART]);
    // B's Today sees none of A's nights.
    expect((await getTodayBootstrap(b.userId, TODAY, NOW)).ready).toEqual({
      state: 'history',
      nights: 0,
      need: 14,
    });
    // A's lift is a 404 for B; B's own lift with the same dates has no Fitbit numbers of A's.
    expect(await getLift(b.userId, bench, '3m', null, NOW)).toBeNull();
    const own = await addExercise(b.userId, 'Bench press');
    await sync(b, [
      m.upsert({ exerciseId: own, date: '2025-10-21', weightG: 100_000, reps: 5 }),
      ...['2025-11-10', '2025-11-13', '2025-11-17', '2025-11-20'].map((date) =>
        m.upsert({ exerciseId: own, date, weightG: 80_000, reps: 5 }),
      ),
    ]);
    const stall = (await getLift(b.userId, own, '3m', null, NOW))!.insights.stall!;
    expect(stall.basedOn.nights).toBe(0);
    expect(stall.changed.map((r) => r.key)).not.toContain('sleep');
    expect(stall.same).not.toContain('sleep');
    expect((await getLift(b.userId, own, '3m', null, NOW))!.insights.sleep).toMatchObject({
      state: 'need',
      have: 0,
    });
    // 2a lists only B's lift.
    const lifts = (await getProgress(b.userId, NOW)).lifts;
    expect(lifts.map((l) => l.id)).toEqual([own]);
  });
});
