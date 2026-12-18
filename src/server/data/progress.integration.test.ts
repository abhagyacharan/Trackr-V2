import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { addDays } from '@/modules/today/dates';
import { db } from '@/server/db';
import { profile } from '@/server/db/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import { addExercise, addHabit, addTicks, m, makeUser, sync } from '../../../tests/setup/lift-kit';
import { HISTORY_PAGE_DAYS, getLift, getProgress } from './progress';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);

// A fixed clock: 23:30 UTC on Sunday 30 Nov 2025 is 12:30 on Monday 1 Dec in Auckland.
const NOW = new Date('2025-11-30T23:30:00Z');

async function setZone(userId: string, timeZone: string) {
  await db.update(profile).set({ timeZone }).where(eq(profile.userId, userId));
}

describe('getProgress', () => {
  it('is empty for a new user', async () => {
    const u = await user();
    const p = await getProgress(u.userId, NOW);
    expect(p.profile).toEqual({ units: 'kg', timeZone: 'UTC' });
    expect(p.month).toEqual({ gymDays: 0, prs: 0 });
    expect(p.lifts).toEqual([]);
    expect(p.habitsWeek).toEqual([]);
    expect(p.recentCutoff).toBe(addDays('2025-11-30', -90));
    expect(p.streak.weeks).toBe(0);
    expect(p.streak.target).toBe(3);
    expect(p.streak.thisWeek).toEqual({
      start: '2025-11-24',
      done: 0,
      days: [false, false, false, false, false, false, false],
      todayIndex: 6,
    });
    expect(p.streak.last8.map((w) => w.state)).toEqual([
      'missed',
      'missed',
      'missed',
      'missed',
      'missed',
      'missed',
      'missed',
      'now',
    ]);
  });

  it('counts streak, month, habits and lifts from a seeded history, in the profile time zone', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    const pullups = await addExercise(u.userId, 'Pull-ups', { kind: 'bodyweight' });
    const old = await addExercise(u.userId, 'Old lift', { archived: true });
    await addExercise(u.userId, 'Never logged');
    const r = await sync(u, [
      m.upsert({ exerciseId: bench, date: '2025-11-28', weightG: 100_000, reps: 5 }), // first log, the day's best: PR
      m.upsert({ exerciseId: pullups, date: '2025-11-29', weightG: 0, reps: 8 }), // first log, the day's best: PR (reps)
      m.upsert({ exerciseId: bench, date: '2025-11-30', weightG: 105_000, reps: 5 }), // PR
      m.upsert({ exerciseId: bench, date: '2025-12-01', weightG: 110_000, reps: 5 }), // PR
      m.upsert({ exerciseId: bench, date: '2025-12-01', weightG: 112_500, reps: 5 }), // PR
      m.upsert({ exerciseId: pullups, date: '2025-12-02', weightG: 0, reps: 10 }), // PR (reps)
      m.upsert({ exerciseId: old, date: '2025-10-01', weightG: 20_000, reps: 10 }),
    ]);
    expect(r.rejected).toEqual([]);
    const water = await addHabit(u.userId, 'Water', { position: 0 });
    const gone = await addHabit(u.userId, 'Gone', { position: 1, archived: true });
    await addTicks(u.userId, water, ['2025-11-25', '2025-11-30', '2025-12-01']);
    await addTicks(u.userId, gone, ['2025-11-30']);

    // UTC: today is Sun 30 Nov. November has 28, 29, 30 (3 gym days) and three PR sets (the
    // first days' best sets count).
    const utc = await getProgress(u.userId, NOW);
    expect(utc.month).toEqual({ gymDays: 3, prs: 3 });
    expect(utc.streak.weeks).toBe(1); // this week (24–30 Nov) met 3 of 3
    expect(utc.streak.thisWeek).toMatchObject({ start: '2025-11-24', done: 3, todayIndex: 6 });
    expect(utc.habitsWeek).toEqual([
      { id: water, name: 'Water', last7: [false, true, false, false, false, false, true] },
    ]);
    expect(utc.recentCutoff).toBe('2025-09-01');

    // Auckland: today is Mon 1 Dec. December has 1 and 2 Dec and three PR sets.
    await setZone(u.userId, 'Pacific/Auckland');
    const nz = await getProgress(u.userId, NOW);
    expect(nz.profile.timeZone).toBe('Pacific/Auckland');
    expect(nz.month).toEqual({ gymDays: 2, prs: 3 });
    expect(nz.streak.weeks).toBe(1); // last week met; this week 2 of 3
    expect(nz.streak.thisWeek).toEqual({
      start: '2025-12-01',
      done: 2,
      days: [true, true, false, false, false, false, false],
      todayIndex: 0,
    });
    expect(nz.streak.last8.slice(-2)).toEqual([
      { start: '2025-11-24', state: 'met' },
      { start: '2025-12-01', state: 'now' },
    ]);
    expect(nz.habitsWeek[0].last7).toEqual([true, false, false, false, false, true, true]);

    // Lifts: non-archived with sets, newest lastLogged first.
    expect(nz.lifts.map((l) => l.name)).toEqual(['Pull-ups', 'Bench press']);
    const [pu, bp] = nz.lifts;
    expect(pu).toEqual({
      id: pullups,
      name: 'Pull-ups',
      kind: 'bodyweight',
      perDumbbell: false,
      muscle: null,
      metric: 'reps',
      best: 10,
      change: 'new',
      spark: [8, 10],
      lastPrDate: '2025-12-02',
      lastLogged: '2025-12-02',
      prCount: 2,
      stalledSince: null,
    });
    expect(bp).toMatchObject({
      metric: 'e1rm',
      best: 131_250, // 112.5 kg × 5: 112 500 × 35 / 30
      change: 'new',
      spark: [116_667, 122_500, 131_250],
      lastPrDate: '2025-12-01',
      lastLogged: '2025-12-01',
      prCount: 4,
    });
  });

  it('gives the 4-week change against the 28 days before', async () => {
    const u = await user();
    const squat = await addExercise(u.userId, 'Back squat');
    await sync(u, [
      m.upsert({ exerciseId: squat, date: '2025-10-20', weightG: 100_000, reps: 1 }),
      m.upsert({ exerciseId: squat, date: '2025-11-20', weightG: 105_000, reps: 1 }),
    ]);
    const [lift] = (await getProgress(u.userId, NOW)).lifts;
    expect(lift.change).toEqual({ delta: 108_500 - 103_333 });
  });

  it('never shows another user’s data', async () => {
    const a = await user();
    const b = await user();
    const bench = await addExercise(a.userId, 'Bench press');
    await sync(a, [m.upsert({ exerciseId: bench, date: '2025-11-28', weightG: 60_000, reps: 5 })]);
    const h = await addHabit(a.userId, 'Creatine');
    await addTicks(a.userId, h, ['2025-11-30']);

    const pb = await getProgress(b.userId, NOW);
    expect(pb.lifts).toEqual([]);
    expect(pb.habitsWeek).toEqual([]);
    expect(pb.month).toEqual({ gymDays: 0, prs: 0 });
    expect(pb.streak.thisWeek.done).toBe(0);
    expect(await getLift(b.userId, bench, 'all', null, NOW)).toBeNull();
  });
});

describe('getLift', () => {
  it('is null for a missing, malformed or not-owned id', async () => {
    const a = await user();
    const b = await user();
    const bench = await addExercise(a.userId, 'Bench press');
    expect(await getLift(b.userId, bench, '3m')).toBeNull();
    expect(await getLift(a.userId, crypto.randomUUID(), '3m')).toBeNull();
    expect(await getLift(a.userId, 'not-a-uuid', '3m')).toBeNull();
    expect(await getLift(a.userId, bench, '3m')).not.toBeNull();
  });

  it('reads an archived exercise, and one with no sets', async () => {
    const u = await user();
    const old = await addExercise(u.userId, 'Old lift', { archived: true });
    expect(await getLift(u.userId, old, 'all', null, NOW)).toEqual({
      insights: { stall: null, sleep: null },
      profile: { units: 'kg' },
      exercise: {
        id: old,
        name: 'Old lift',
        kind: 'weights',
        perDumbbell: false,
        muscle: null,
        subgroup: null,
      },
      metric: 'e1rm',
      range: 'all',
      points: [],
      best: null,
      bestByReps: [],
      history: [],
      nextCursor: null,
    });
    await sync(u, [m.upsert({ exerciseId: old, date: '2025-11-01', weightG: 40_000, reps: 8 })]);
    const lift = await getLift(u.userId, old, 'all', null, NOW);
    expect(lift?.points).toEqual([{ date: '2025-11-01', value: 50_667, pr: true }]);
  });

  it('cuts points to the range; best and best by reps stay all-time', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    await sync(u, [
      m.upsert({ exerciseId: bench, date: '2024-06-01', weightG: 120_000, reps: 3 }), // 132 000
      m.upsert({ exerciseId: bench, date: '2025-03-01', weightG: 100_000, reps: 5 }), // 116 667
      m.upsert({ exerciseId: bench, date: '2025-11-01', weightG: 100_000, reps: 6 }), // 120 000
      m.upsert({ exerciseId: bench, date: '2025-11-20', weightG: 60_000, reps: 15 }),
    ]);
    const dates = async (range: '3m' | '1y' | 'all') =>
      (await getLift(u.userId, bench, range, null, NOW))!.points.map((p) => p.date);
    expect(await dates('3m')).toEqual(['2025-11-01']);
    expect(await dates('1y')).toEqual(['2025-03-01', '2025-11-01']);
    expect(await dates('all')).toEqual(['2024-06-01', '2025-03-01', '2025-11-01']);

    const lift = (await getLift(u.userId, bench, '3m', null, NOW))!;
    expect(lift.range).toBe('3m');
    expect(lift.best).toEqual({ value: 132_000, date: '2024-06-01' });
    expect(lift.bestByReps).toEqual([
      { reps: 3, weightG: 120_000, date: '2024-06-01', repsDone: 3 },
      { reps: 5, weightG: 100_000, date: '2025-03-01', repsDone: 5 },
      { reps: 6, weightG: 100_000, date: '2025-11-01', repsDone: 6 },
      { reps: '13+', weightG: 60_000, date: '2025-11-20', repsDone: 15 },
    ]);
    // The 15-rep day has no e1RM: in the history, not on the chart.
    expect(lift.history.map((d) => d.date)).toEqual([
      '2025-11-20',
      '2025-11-01',
      '2025-03-01',
      '2024-06-01',
    ]);
  });

  it('uses most reps for a bodyweight lift never loaded, e1RM once loaded', async () => {
    const u = await user();
    const dips = await addExercise(u.userId, 'Dips', { kind: 'bodyweight' });
    await sync(u, [
      m.upsert({ exerciseId: dips, date: '2025-11-01', weightG: 0, reps: 10 }),
      m.upsert({ exerciseId: dips, date: '2025-11-03', weightG: 0, reps: 12 }),
    ]);
    const reps = (await getLift(u.userId, dips, '3m', null, NOW))!;
    expect(reps.metric).toBe('reps');
    expect(reps.points).toEqual([
      { date: '2025-11-01', value: 10, pr: true },
      { date: '2025-11-03', value: 12, pr: true },
    ]);
    expect(reps.best).toEqual({ value: 12, date: '2025-11-03' });

    await sync(u, [m.upsert({ exerciseId: dips, date: '2025-11-05', weightG: 10_000, reps: 6 })]);
    const loaded = (await getLift(u.userId, dips, '3m', null, NOW))!;
    expect(loaded.metric).toBe('e1rm');
    expect(loaded.best).toEqual({ value: 12_000, date: '2025-11-05' });
    // the unloaded days have no e1RM: off the chart, still in the history and best by reps
    expect(loaded.points.map((p) => [p.date, p.value])).toEqual([['2025-11-05', 12_000]]);
    expect(loaded.history.map((d) => d.date)).toEqual(['2025-11-05', '2025-11-03', '2025-11-01']);
    expect(loaded.bestByReps.map((r) => [r.reps, r.weightG])).toEqual([
      [6, 10_000],
      [10, 0],
      [12, 0],
    ]);
    const [summary] = (await getProgress(u.userId, NOW)).lifts;
    expect(summary).toMatchObject({ metric: 'e1rm', best: 12_000, spark: [12_000], change: 'new' });
  });

  it('pages the history 20 days at a time, newest first, with the best set of each day', async () => {
    const u = await user();
    const row = await addExercise(u.userId, 'Barbell row');
    const start = '2025-08-01';
    const ids: { light: string; heavy: string }[] = [];
    const mutations = [];
    for (let i = 0; i < 45; i++) {
      const date = addDays(start, i);
      const light = m.upsert({ exerciseId: row, date, weightG: 40_000, reps: 8 });
      const heavy = m.upsert({ exerciseId: row, date, weightG: 60_000 + i * 500, reps: 5 });
      ids.push({ heavy: heavy.set.id, light: light.set.id });
      mutations.push(light, heavy);
    }
    expect((await sync(u, mutations)).rejected).toEqual([]);

    const p1 = (await getLift(u.userId, row, 'all', null, NOW))!;
    expect(p1.history).toHaveLength(HISTORY_PAGE_DAYS);
    expect(p1.history[0].date).toBe(addDays(start, 44));
    expect(p1.history[0].sets.map((s) => s.id)).toEqual([ids[44].light, ids[44].heavy]);
    expect(p1.history[0].bestSetId).toBe(ids[44].heavy);
    expect(p1.nextCursor).toBe(addDays(start, 25));

    const p2 = (await getLift(u.userId, row, 'all', p1.nextCursor, NOW))!;
    expect(p2.history.map((d) => d.date)).toEqual(
      Array.from({ length: 20 }, (_, i) => addDays(start, 24 - i)),
    );
    expect(p2.nextCursor).toBe(addDays(start, 5));

    const p3 = (await getLift(u.userId, row, 'all', p2.nextCursor, NOW))!;
    expect(p3.history.map((d) => d.date)).toEqual(
      Array.from({ length: 5 }, (_, i) => addDays(start, 4 - i)),
    );
    expect(p3.nextCursor).toBeNull();
    // Points and bests do not page.
    expect(p3.points).toHaveLength(45);

    // Exactly one page: no next cursor.
    const p0 = (await getLift(u.userId, row, 'all', addDays(start, 20), NOW))!;
    expect(p0.history).toHaveLength(20);
    expect(p0.nextCursor).toBeNull();
  });
});
