import { and, asc, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { HEART_SCOPE } from '@/modules/activity/scopes';
import type { Mutation } from '@/modules/sync/schema';
import { addDays } from '@/modules/today/dates';
import { db } from '@/server/db';
import {
  googleConnection,
  liftSet,
  profile,
  workout,
  workoutDay,
  workoutHeart,
} from '@/server/db/schema';
import { renameTo } from '@/modules/workouts/rename';
import { WorkoutCursor } from '@/modules/workouts/schema';
import { cleanup } from '../../../tests/setup/auth-kit';
import {
  addExercise,
  addHeart,
  addSplit,
  m,
  makeUser,
  workoutCounts,
} from '../../../tests/setup/lift-kit';
import { uuidv7 } from '../../../tests/setup/uuidv7';
import { upsertHealthDays } from './activity';
import { applyMutations } from './sync';
import { getTodayBootstrap } from './today';
import { getRunningWorkout, getWorkoutSummary, listWorkouts, WORKOUTS_PAGE } from './workouts';

// The M8 workout rules (spec m8-workouts "Rules fixed for the build") on a real database.

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const DAY = '2026-12-20';
const NOW = new Date(`${DAY}T20:00:00Z`);
/** `HH:MM` (or HH:MM:SS) on DAY, as an ISO instant. */
const at = (time: string, day = DAY) => new Date(`${day}T${time}Z`).toISOString();

const user = async () => (await makeUser(ips, userIds)).userId;

/** Applies the mutations and expects none to be refused. */
async function apply(userId: string, mutations: Mutation[], now = NOW) {
  const res = await applyMutations(userId, mutations, now);
  expect(res.rejected).toEqual([]);
  expect(res.applied).toHaveLength(mutations.length);
}

const errorsOf = async (userId: string, mutation: unknown, now = NOW) =>
  (await applyMutations(userId, [mutation], now)).rejected.map((r) => r.error);

const stored = async (userId: string) =>
  (
    await db
      .select()
      .from(workout)
      .where(eq(workout.userId, userId))
      .orderBy(asc(workout.startedAt), asc(workout.id))
  ).map((w) => ({
    id: w.id,
    kind: w.kind,
    date: w.date,
    startedAt: w.startedAt.toISOString(),
    endedAt: w.endedAt?.toISOString() ?? null,
    pauses: w.pauses,
  }));

const one = async (userId: string, id: string) => (await stored(userId)).find((w) => w.id === id)!;

describe('workout.upsert', () => {
  it('start, pause, resume, finish and undo finish are the same mutation; replays are harmless', async () => {
    const u = await user();
    const id = uuidv7();
    const start = m.workout({ id, startedAt: at('10:00') });
    const pause = m.workout({
      id,
      startedAt: at('10:00'),
      pauses: [{ from: at('10:20'), to: null }],
    });
    const resume = m.workout({
      id,
      startedAt: at('10:00'),
      pauses: [{ from: at('10:20'), to: at('10:25') }],
    });
    const finish = m.workout({ ...resume.workout, endedAt: at('11:00') });

    await apply(u, [start]);
    expect(await stored(u)).toEqual([
      { id, kind: 'weights', date: DAY, startedAt: at('10:00'), endedAt: null, pauses: [] },
    ]);
    await apply(u, [pause]);
    expect((await one(u, id)).pauses).toEqual([{ from: at('10:20'), to: null }]);
    await apply(u, [resume, finish]);
    const done = await stored(u);
    expect(done).toEqual([
      {
        id,
        kind: 'weights',
        date: DAY,
        startedAt: at('10:00'),
        endedAt: at('11:00'),
        pauses: [{ from: at('10:20'), to: at('10:25') }],
      },
    ]);

    await apply(u, [finish]);
    await apply(u, [start, pause, resume, finish]);
    expect(await stored(u)).toEqual(done);

    await apply(u, [m.workout({ ...resume.workout, endedAt: null })]);
    expect((await getRunningWorkout(u))?.id).toBe(id);
  });

  it('caps a finish at 24 hours and closes an open pause at the finish', async () => {
    const u = await user();
    const w = m.workout({
      startedAt: at('10:00', '2026-12-18'),
      endedAt: at('12:00', '2026-12-19'),
      pauses: [{ from: at('11:00', '2026-12-18'), to: null }],
    });
    await apply(u, [w]);
    expect(await one(u, w.workout.id)).toMatchObject({
      endedAt: at('10:00', '2026-12-19'),
      pauses: [{ from: at('11:00', '2026-12-18'), to: at('10:00', '2026-12-19') }],
    });
  });

  it('clips pauses to the workout and drops the ones outside it', async () => {
    const u = await user();
    const w = m.workout({
      startedAt: at('10:00'),
      endedAt: at('11:00'),
      pauses: [
        { from: at('09:00'), to: at('09:30') },
        { from: at('09:50'), to: at('10:05') },
        { from: at('10:30'), to: at('10:30') },
        { from: at('10:55'), to: at('11:10') },
        { from: at('11:20'), to: null },
      ],
    });
    await apply(u, [w]);
    expect((await one(u, w.workout.id)).pauses).toEqual([
      { from: at('10:00'), to: at('10:05') },
      { from: at('10:55'), to: at('11:00') },
    ]);
  });

  it('a finish at the very moment of the start is kept, not refused', async () => {
    const u = await user();
    const w = m.workout({ startedAt: at('10:00'), endedAt: at('10:00') });
    await apply(u, [w]);
    expect((await one(u, w.workout.id)).endedAt).toBe(at('10:00:00.001'));
  });

  it('refuses a start over 5 minutes ahead or before 2000, and broken input', async () => {
    const u = await user();
    expect(await errorsOf(u, m.workout({ startedAt: at('20:05:00.001') }))).toEqual([
      'invalid_date',
    ]);
    expect(await errorsOf(u, m.workout({ startedAt: at('10:00', '1999-12-31') }))).toEqual([
      'invalid_date',
    ]);
    expect(await errorsOf(u, m.workout({ startedAt: at('10:00'), endedAt: at('09:59') }))).toEqual([
      'invalid',
    ]);
    expect(
      await errorsOf(
        u,
        m.workout({ startedAt: at('10:00'), pauses: [{ from: at('10:20'), to: at('10:10') }] }),
      ),
    ).toEqual(['invalid']);
    expect(await stored(u)).toEqual([]);
    await apply(u, [m.workout({ startedAt: at('20:05') })]);
  });

  it('works out the date in the profile’s time zone, across midnight, and keeps it', async () => {
    const u = await user();
    const zone = (timeZone: string) =>
      db.update(profile).set({ timeZone }).where(eq(profile.userId, u));
    await zone('Asia/Kolkata'); // UTC+5:30
    const late = m.workout({ startedAt: at('18:29'), endedAt: at('19:30') }); // 23:59 to 01:00
    const early = m.workout({ startedAt: at('18:30'), endedAt: at('19:00') }); // 00:00
    await apply(u, [late, early]);
    expect((await one(u, late.workout.id)).date).toBe(DAY);
    expect((await one(u, early.workout.id)).date).toBe(addDays(DAY, 1));

    // A floating date: the same workout sent again from another zone stays where it was.
    await zone('America/Los_Angeles');
    await apply(u, [early]);
    expect((await one(u, early.workout.id)).date).toBe(addDays(DAY, 1));
    // A new start is a new date.
    await apply(u, [m.workout({ ...early.workout, startedAt: at('07:00') })]);
    expect((await one(u, early.workout.id)).date).toBe(addDays(DAY, -1));
  });
});

describe('one running workout per user', () => {
  /** A at 10:00 with sets at 10:10, 10:40 and 11:20 (B's), B at 11:00. */
  async function twoStarts() {
    const u = await user();
    const bench = await addExercise(u, 'Bench press');
    const set = (time: string) =>
      m.upsert({ exerciseId: bench, date: DAY, weightG: 60_000, reps: 5, loggedAt: at(time) });
    await apply(u, [set('10:10'), set('10:40'), set('11:20')]);
    const a = m.workout({
      startedAt: at('10:00'),
      pauses: [
        { from: at('10:30'), to: at('10:32') },
        { from: at('10:35'), to: null },
      ],
    });
    const b = m.workout({ startedAt: at('11:00'), kind: 'running' });
    return { u, a, b };
  }

  const ended = (a: Mutation & { type: 'workout.upsert' }) => ({
    id: a.workout.id,
    endedAt: at('10:40'),
    pauses: [
      { from: at('10:30'), to: at('10:32') },
      { from: at('10:35'), to: at('10:40') },
    ],
  });

  it('a later start ends the running one at its last set before it', async () => {
    const { u, a, b } = await twoStarts();
    await apply(u, [a]);
    await apply(u, [b]);
    expect(await stored(u)).toMatchObject([ended(a), { id: b.workout.id, endedAt: null }]);
    await apply(u, [a, b, a]);
    expect(await stored(u)).toMatchObject([ended(a), { id: b.workout.id, endedAt: null }]);
  });

  it('an older start that arrives late ends itself; the newer one keeps running', async () => {
    const { u, a, b } = await twoStarts();
    await apply(u, [b]);
    await apply(u, [a]);
    expect(await stored(u)).toMatchObject([ended(a), { id: b.workout.id, endedAt: null }]);
    expect((await getRunningWorkout(u))?.id).toBe(b.workout.id);
  });

  it('without sets it ends at the newer start, at most 24 hours in', async () => {
    const u = await user();
    const old = m.workout({ startedAt: at('08:00', '2026-12-17') });
    const mid = m.workout({ startedAt: at('09:00') });
    const last = m.workout({ startedAt: at('11:00') });
    await apply(u, [old, mid, last]);
    expect((await stored(u)).map((w) => w.endedAt)).toEqual([
      at('08:00', '2026-12-18'),
      at('11:00'),
      null,
    ]);
  });

  it('two with the same start: one runs, the same one in both orders', async () => {
    const ids = [uuidv7(), uuidv7()].sort();
    for (const order of [
      [0, 1],
      [1, 0],
    ]) {
      const u = await user();
      const both = ids.map((id) => m.workout({ id, startedAt: at('10:00') }));
      await apply(u, [both[order[0]], both[order[1]]]);
      expect((await stored(u)).map((w) => [w.id, w.endedAt])).toEqual([
        [ids[0], at('10:00:00.001')],
        [ids[1], null],
      ]);
      await db.delete(workout).where(eq(workout.userId, u)); // the ids are used again
    }
  });

  it('two requests at the same moment leave exactly one running', async () => {
    for (let round = 0; round < 5; round++) {
      const u = await user();
      const starts = ['10:00', '10:30', '11:00', '10:15'].map((t) =>
        m.workout({ startedAt: at(t) }),
      );
      await Promise.all(starts.map((s) => apply(u, [s])));
      const rows = await stored(u);
      expect(rows).toHaveLength(4);
      expect(rows.filter((w) => w.endedAt === null).map((w) => w.id)).toEqual([
        starts[2].workout.id,
      ]);
    }
  });

  it('another user’s running workout is left alone', async () => {
    const a = await user();
    const b = await user();
    await apply(a, [m.workout({ startedAt: at('10:00') })]);
    await apply(b, [m.workout({ startedAt: at('11:00') })]);
    expect(await getRunningWorkout(a)).not.toBeNull();
    expect(await getRunningWorkout(b)).not.toBeNull();
  });
});

describe('workout.delete and the stored heart rate', () => {
  it('deletes the workout and its heart rate, keeps the sets; missing is applied', async () => {
    const u = await user();
    const bench = await addExercise(u, 'Bench press');
    const w = m.workout({ startedAt: at('10:00'), endedAt: at('11:00') });
    await apply(u, [
      w,
      m.upsert({
        exerciseId: bench,
        date: DAY,
        weightG: 60_000,
        reps: 5,
        loggedAt: at('10:10'),
      }),
    ]);
    await addHeart(u, w.workout.id);
    await apply(u, [m.delWorkout(w.workout.id), m.delWorkout(w.workout.id)]);
    await apply(u, [m.delWorkout(uuidv7())]);
    expect(await workoutCounts(u)).toEqual({ workouts: 0, hearts: 0 });
    expect(await db.$count(liftSet, eq(liftSet.userId, u))).toBe(1);
  });

  it('new times empty the heart rate, to be read again; the same times keep it', async () => {
    const u = await user();
    const w = m.workout({
      startedAt: at('10:00'),
      endedAt: at('11:00'),
      pauses: [{ from: at('10:20'), to: null }],
    });
    await apply(u, [w]);
    await addHeart(u, w.workout.id);
    await apply(u, [w]);
    await apply(u, [
      m.workout({ ...w.workout, startedAt: '2026-12-20T15:30:00+05:30' }), // the same instant
    ]);
    const heart = async () =>
      (await db.select().from(workoutHeart).where(eq(workoutHeart.userId, u)))[0];
    expect((await heart()).series.length).toBeGreaterThan(0);

    for (const change of [
      { startedAt: at('10:01') },
      { endedAt: at('11:01') },
      { endedAt: null },
      { pauses: [] },
    ]) {
      await apply(u, [w]);
      await db.delete(workoutHeart).where(eq(workoutHeart.userId, u));
      await addHeart(u, w.workout.id);
      await apply(u, [m.workout({ ...w.workout, ...change })]);
      expect(await heart(), JSON.stringify(change)).toMatchObject({
        avgBpm: null,
        maxBpm: null,
        caloriesKcal: null,
        series: [],
        complete: false,
      });
    }
  });
});

describe('ownership', () => {
  it('user B cannot read, change, finish or delete A’s workout, and B’s sets stay out of it', async () => {
    const a = await user();
    const b = await user();
    const benchA = await addExercise(a, 'Bench press');
    const benchB = await addExercise(b, 'Bench press');
    const set = (exerciseId: string) =>
      m.upsert({ exerciseId, date: DAY, weightG: 60_000, reps: 5, loggedAt: at('10:10') });
    const w = m.workout({ startedAt: at('10:00') });
    const mine = set(benchA);
    await apply(a, [w, mine]);
    await apply(b, [set(benchB)]);
    const running = m.workout({ startedAt: at('09:00') });
    await apply(b, [running]);
    const before = await stored(a);

    for (const change of [{}, { endedAt: at('10:30') }, { kind: 'running' as const }]) {
      expect(await errorsOf(b, m.workout({ ...w.workout, ...change }))).toEqual(['not_found']);
    }
    // B's own running one was not ended by the refused start either.
    expect((await getRunningWorkout(b))?.id).toBe(running.workout.id);
    await apply(b, [m.delWorkout(w.workout.id)]); // like a missing one: nothing happens
    expect(await stored(a)).toEqual(before);

    expect(await getWorkoutSummary(b, w.workout.id, NOW)).toBeNull();
    const summary = (await getWorkoutSummary(a, w.workout.id, NOW))!;
    expect(summary.sets.map((s) => s.id)).toEqual([mine.set.id]);
    expect(summary.workout).toMatchObject({ sets: 1, totalG: 300_000 });
    expect(summary.exercises.map((e) => e.id)).toEqual([benchA]);

    await apply(a, [m.workout({ ...w.workout, endedAt: at('11:00') })]);
    expect((await listWorkouts(b, null, NOW)).items).toEqual([]);
    expect((await listWorkouts(a, null, NOW)).items).toHaveLength(1);
  });
});

describe('rename', () => {
  const dayOf = async (userId: string, date = DAY) =>
    (
      await db
        .select({ id: workoutDay.splitDayId })
        .from(workoutDay)
        .where(and(eq(workoutDay.userId, userId), eq(workoutDay.date, date)))
    )[0]?.id;
  const rowOf = async (userId: string, id: string) =>
    (await listWorkouts(userId, null, NOW)).items.find((w) => w.id === id)!;

  /** A finished session on DAY with one set, recorded as Push. */
  async function trained() {
    const u = await user();
    const bench = await addExercise(u, 'Bench press');
    const [push, pull, legs] = await addSplit(u, [
      { name: 'Push' },
      { name: 'Pull' },
      { name: 'Legs' },
    ]);
    const w = m.workout({ startedAt: at('10:00'), endedAt: at('11:00') });
    await apply(u, [
      m.upsert({ exerciseId: bench, date: DAY, weightG: 60_000, reps: 5, loggedAt: at('10:10') }),
      w,
    ]);
    expect(await dayOf(u)).toBe(push);
    const rename = (name: string | null, splitDayId?: string | null) =>
      m.workout({ ...w.workout, name, ...(splitDayId === undefined ? {} : { splitDayId }) });
    const next = async () =>
      (await getTodayBootstrap(u, addDays(DAY, 1), new Date(`${addDays(DAY, 1)}T08:00:00Z`))).nextUp
        .dayId;
    return { u, bench, push, pull, legs, w, rename, next };
  }

  it('a name outside the split leaves next up where it was; another split day moves it', async () => {
    const { u, push, pull, legs, w, rename, next } = await trained();
    expect(await next()).toBe(pull);

    const { splitDays } = await getTodayBootstrap(u, DAY, NOW);
    const input = { kind: 'weights', title: 'Push', date: DAY, sharesDay: false } as const;
    const said = renameTo({ ...input, days: splitDays, name: 'Full body' });
    expect(said.note).toContain('Push stays next');

    await apply(u, [rename(said.name, said.splitDayId)]);
    expect(await rowOf(u, w.workout.id)).toMatchObject({ name: 'Full body', title: 'Full body' });
    expect(await dayOf(u)).toBeNull();
    expect(await next()).toBe(push);

    // Another set that day does not record Push again.
    await apply(u, [
      m.upsert({
        exerciseId: await addExercise(u, 'Squat'),
        date: DAY,
        weightG: 80_000,
        reps: 5,
        loggedAt: at('10:30'),
      }),
    ]);
    expect(await dayOf(u)).toBeNull();

    const change = rename('Pull', pull);
    await apply(u, [change, change]); // a replay is harmless
    expect((await rowOf(u, w.workout.id)).title).toBe('Pull');
    expect(await next()).toBe(legs);
  });

  it('the sheet says the next up the server then has, also after the same day twice', async () => {
    const { u, bench, push, pull, w, rename, next } = await trained();
    const before = addDays(DAY, -2);
    await apply(u, [
      m.choose(before, push),
      m.upsert({ exerciseId: bench, date: before, weightG: 50_000, reps: 5 }),
    ]);
    const { splitDays } = await getTodayBootstrap(u, DAY, NOW);
    expect(splitDays[0]).toMatchObject({ lastTrained: DAY, trainedBefore: before });
    expect(splitDays[1]).toMatchObject({ lastTrained: null, trainedBefore: null });
    const input = { kind: 'weights', title: 'Push', date: DAY, sharesDay: false } as const;
    const said = renameTo({ ...input, days: splitDays, name: 'Full body' });
    expect(said.toast).toBe('Renamed to Full body. Pull is next');
    await apply(u, [rename(said.name, said.splitDayId)]);
    expect(await next()).toBe(pull);
    expect((await rowOf(u, w.workout.id)).title).toBe('Full body');
  });

  it('an older app, which sends no name, keeps it; the heart rate stays too', async () => {
    const { u, push, w, rename } = await trained();
    await addHeart(u, w.workout.id);
    await apply(u, [rename('Full body'), w]);
    expect(await rowOf(u, w.workout.id)).toMatchObject({ title: 'Full body', avgBpm: 118 });
    // No split day was sent: the day is not touched.
    expect(await dayOf(u)).toBe(push);
    await apply(u, [rename(null)]);
    expect((await rowOf(u, w.workout.id)).title).toBe('Push');
  });

  it('leaves the day alone when another session of it is named by the split', async () => {
    const { u, push, w, rename } = await trained();
    const evening = m.workout({ startedAt: at('18:00'), endedAt: at('19:00') });
    await apply(u, [evening, rename('Full body', null)]);
    expect((await rowOf(u, w.workout.id)).title).toBe('Full body');
    expect((await rowOf(u, evening.workout.id)).title).toBe('Push');
    expect(await dayOf(u)).toBe(push);
  });

  it('keeps the name and not the day for a split day of someone else, a Rest day or a missing one', async () => {
    const { u, push, w, rename } = await trained();
    const other = await user();
    const [theirs] = await addSplit(other, [{ name: 'Pull' }]);
    for (const id of [theirs, uuidv7()]) {
      await apply(u, [rename('Pull', id)]);
      expect((await rowOf(u, w.workout.id)).title).toBe('Pull');
      expect(await dayOf(u)).toBe(push);
    }
    // And B cannot rename A's.
    expect(await errorsOf(other, rename('Mine', theirs))).toEqual(['not_found']);
    expect((await rowOf(u, w.workout.id)).title).toBe('Pull');
    expect(await dayOf(other)).toBeUndefined();
  });

  it('refuses a name that is empty, too long or more than one line', async () => {
    const { u, rename } = await trained();
    for (const name of ['', '   ', 'x'.repeat(41), 'a\nb', 'a\u0000b']) {
      expect(await errorsOf(u, rename(name)), JSON.stringify(name)).toEqual(['invalid']);
    }
    await apply(u, [rename(`  ${'x'.repeat(40)}  `)]);
  });

  it('compares sessions of the same name only, in any case', async () => {
    const u = await user();
    const session = (day: string, over: object) =>
      m.workout({ startedAt: at('10:00', day), endedAt: at('11:00', day), ...over });
    const full = session('2026-12-10', { name: 'full body' });
    const plain = session('2026-12-11', {});
    const walk = session('2026-12-12', { kind: 'walking' });
    const mill = session('2026-12-13', { kind: 'walking', name: 'Treadmill' });
    const full2 = session('2026-12-14', { name: 'Full body' });
    const walk2 = session('2026-12-15', { kind: 'walking' });
    const mill2 = session('2026-12-16', { kind: 'walking', name: 'Treadmill' });
    await apply(u, [full, plain, walk, mill, full2, walk2, mill2]);
    const previous = async (w: { workout: { id: string } }) =>
      (await getWorkoutSummary(u, w.workout.id, NOW))?.previous?.id ?? null;
    expect(await previous(full2)).toBe(full.workout.id);
    expect(await previous(walk2)).toBe(walk.workout.id);
    expect(await previous(mill2)).toBe(mill.workout.id);
    expect(await previous(plain)).toBeNull();
    expect(await previous(mill)).toBeNull();
  });
});

describe('the running workout on Today', () => {
  it('is in the bootstrap of any date, and null once finished', async () => {
    const u = await user();
    const w = m.workout({ startedAt: at('10:00'), pauses: [{ from: at('10:20'), to: null }] });
    await apply(u, [w]);
    for (const date of [DAY, addDays(DAY, 1), '2026-12-01']) {
      expect((await getTodayBootstrap(u, date, NOW)).workout, date).toEqual({
        ...w.workout,
        name: null,
        date: DAY,
      });
    }
    await apply(u, [m.workout({ ...w.workout, endedAt: at('11:00') })]);
    expect((await getTodayBootstrap(u, DAY, NOW)).workout).toBeNull();
  });
});

describe('getWorkoutSummary', () => {
  const PREV = '2026-12-13';

  it('adds up the sets inside it, joins last time and the previous one of the same split day', async () => {
    const u = await user();
    const bench = await addExercise(u, 'Bench press');
    const curl = await addExercise(u, 'Dumbbell curl', { perDumbbell: true });
    const dips = await addExercise(u, 'Dips', { kind: 'bodyweight' });
    const unused = await addExercise(u, 'Squat');
    const [push, pull] = await addSplit(u, [{ name: 'Push' }, { name: 'Pull' }]);
    const set = (exerciseId: string, day: string, time: string, weightG: number, reps: number) =>
      m.upsert({ exerciseId, date: day, weightG, reps, loggedAt: at(time, day) });
    const session = (day: string, over: object = {}) =>
      m.workout({ startedAt: at('10:00', day), endedAt: at('11:00', day), ...over });

    const prev = session(PREV);
    const pullDay = session('2026-12-16');
    const run = session('2026-12-17', { kind: 'running' });
    const w = session(DAY, { pauses: [{ from: at('10:20'), to: at('10:30') }] });
    const later = session(DAY, { startedAt: at('15:00'), endedAt: at('16:00') });
    await apply(u, [
      m.choose(PREV, push),
      m.choose('2026-12-16', pull),
      m.choose('2026-12-17', push),
      m.choose(DAY, push),
      set(bench, PREV, '10:10', 60_000, 5),
      set(bench, PREV, '10:20', 60_000, 4),
      // at home after the previous one: in no workout, still last time's
      set(bench, PREV, '20:00', 40_000, 10),
      set(bench, DAY, '10:00', 62_500, 5), // on the start
      set(curl, DAY, '10:40', 12_000, 10),
      set(dips, DAY, '10:45', 10_000, 8),
      set(bench, DAY, '11:00', 50_000, 10), // on the end
      set(unused, DAY, '11:00:00.001', 100_000, 5), // just after
      prev,
      pullDay,
      run,
      w,
      later,
    ]);

    const s = (await getWorkoutSummary(u, w.workout.id, NOW))!;
    expect(s.sets.map((x) => [x.exerciseId, x.loggedAt])).toEqual([
      [bench, at('10:00')],
      [curl, at('10:40')],
      [dips, at('10:45')],
      [bench, at('11:00')],
    ]);
    expect(s.workout).toEqual({
      ...w.workout,
      name: null,
      date: DAY,
      title: 'Push',
      activeMs: 50 * 60_000,
      sets: 4,
      totalG: 62_500 * 5 + 2 * 12_000 * 10 + 50_000 * 10,
      // The best set of a lift's first day is stored as a PR, and not counted as one here.
      prs: 2,
      muscles: { none: 4 },
      avgBpm: null,
    });
    expect(s.sets.filter((x) => x.prKind !== null)).toHaveLength(4);
    expect(s.previous).toMatchObject({
      id: prev.workout.id,
      title: 'Push',
      sets: 2,
      totalG: 540_000,
    });
    expect(s.exercises.map((e) => e.name)).toEqual(['Bench press', 'Dips', 'Dumbbell curl']);
    const b = s.exercises[0];
    expect(b.lastSession?.date).toBe(PREV);
    expect(b.lastSession?.sets).toHaveLength(3);
    // The same ExerciseDto as on Today.
    const today = await getTodayBootstrap(u, DAY, NOW);
    for (const e of s.exercises) expect(today.exercises).toContainEqual(e);
    expect(s.bests).toEqual({
      [bench]: { 4: 60_000, 5: 62_500, 10: 50_000 },
      [curl]: { 10: 12_000 },
      [dips]: { 8: 10_000 },
    });
    // On an older summary they hold what was lifted after it.
    expect((await getWorkoutSummary(u, prev.workout.id, NOW))!.bests![bench][5]).toBe(62_500);
    expect(s.ready).toBeNull();
    expect(s.heart).toEqual({
      state: 'none',
      avg: null,
      max: null,
      caloriesKcal: null,
      stepS: 15,
      series: [],
    });

    // The Pull day had none before it; the run is compared with runs only.
    expect((await getWorkoutSummary(u, pullDay.workout.id, NOW))?.previous).toBeNull();
    const r = (await getWorkoutSummary(u, run.workout.id, NOW))!;
    expect(r.workout.title).toBe('Running');
    expect(r.previous).toBeNull();
    expect((await getWorkoutSummary(u, later.workout.id, NOW))?.previous?.id).toBe(w.workout.id);
  });

  it('names weights without a split day, and the other kinds', async () => {
    const u = await user();
    const [rest] = await addSplit(u, [{ name: 'Rest', isRest: true }]);
    const titles: string[] = [];
    const kinds = ['weights', 'walking', 'cycling', 'swimming', 'badminton', 'other'] as const;
    for (const [i, kind] of kinds.entries()) {
      const day = addDays(DAY, -i - 1);
      await apply(u, [m.workout({ kind, startedAt: at('10:00', day), endedAt: at('11:00', day) })]);
    }
    await apply(u, [
      m.choose(DAY, rest),
      m.workout({ startedAt: at('10:00'), endedAt: at('11:00') }),
    ]);
    const { items } = await listWorkouts(u, null, NOW);
    titles.push(...items.map((w) => w.title));
    expect(titles).toEqual([
      'Weight training',
      'Weight training',
      'Walking',
      'Cycling',
      'Swimming',
      'Badminton',
      'Other activity',
    ]);
    // Both have no split day, so the earlier one is its last time.
    expect((await getWorkoutSummary(u, items[0].id, NOW))?.previous?.id).toBe(items[1].id);
  });

  it('a running one counts to now and compares with finished ones only', async () => {
    const u = await user();
    const w = m.workout({ startedAt: at('19:00'), pauses: [{ from: at('19:50'), to: null }] });
    await apply(u, [w]);
    const s = (await getWorkoutSummary(u, w.workout.id, NOW))!;
    expect(s.workout).toMatchObject({ endedAt: null, activeMs: 50 * 60_000, sets: 0, totalG: 0 });
    expect(s.previous).toBeNull();
  });

  it('answers null for a malformed or missing id', async () => {
    const u = await user();
    expect(await getWorkoutSummary(u, 'nope', NOW)).toBeNull();
    expect(await getWorkoutSummary(u, uuidv7(), NOW)).toBeNull();
  });

  it('gives the heart rate by its state, and the Ready of its date', async () => {
    const u = await user();
    const w = m.workout({ startedAt: at('10:00'), endedAt: at('11:00') });
    await apply(u, [w]);
    const id = w.workout.id;
    const connect = (scopes: string) =>
      db
        .insert(googleConnection)
        .values({
          userId: u,
          healthUserId: 'h-1',
          scopes,
          refreshTokenEnc: Buffer.from('r'),
          accessTokenEnc: Buffer.from('a'),
          accessExpiresAt: NOW,
        })
        .onConflictDoUpdate({ target: googleConnection.userId, set: { scopes } });
    const summary = async (now = NOW) => (await getWorkoutSummary(u, id, now))!;

    await connect('activity');
    expect((await summary()).heart.state).toBe('denied');
    expect((await summary()).ready).toBeNull();

    await connect(`activity ${HEART_SCOPE}`);
    expect((await summary()).heart.state).toBe('waiting');
    expect((await summary(new Date('2026-12-22T11:00:00Z'))).heart.state).toBe('missing');
    expect((await summary()).ready).toEqual({ state: 'history', nights: 0, need: 14 });

    await upsertHealthDays(
      u,
      Object.fromEntries(
        Array.from({ length: 21 }, (_, i) => [addDays(DAY, -i), { restingHr: 58, hrvMs: 40 }]),
      ),
      NOW,
    );
    expect((await summary()).ready).toMatchObject({ state: 'ready', word: 'normal', basedOn: 20 });
    expect((await summary()).ready).toEqual((await getTodayBootstrap(u, DAY, NOW)).ready);

    await addHeart(u, id, { caloriesKcal: 310 });
    const full = await summary();
    expect(full.heart).toMatchObject({
      state: 'full',
      avg: 118,
      max: 151,
      caloriesKcal: 310,
      stepS: 15,
    });
    expect(full.heart.series).toHaveLength(240);
    expect(full.heart.series.slice(0, 3)).toEqual([null, 100, 101]);
    expect(full.workout.avgBpm).toBe(118);
    expect((await listWorkouts(u, null, NOW)).items[0].avgBpm).toBe(118);

    await db
      .update(workoutHeart)
      .set({ series: [90, null, 95] })
      .where(and(eq(workoutHeart.workoutId, id), eq(workoutHeart.userId, u)));
    expect((await summary()).heart).toMatchObject({
      state: 'sparse',
      avg: 118,
      max: 151,
      series: [],
    });
  });
});

describe('listWorkouts', () => {
  it('pages newest first without gaps or repeats, even when several share a start', async () => {
    const u = await user();
    const base = Date.parse(at('10:00', '2026-11-01'));
    // 45 finished: starts in groups of 7, so page ends fall inside a group. One more runs.
    const rows = Array.from({ length: 45 }, (_, i) => {
      const startedAt = new Date(base + Math.floor(i / 7) * 86_400_000);
      return {
        id: uuidv7(),
        userId: u,
        kind: 'running' as const,
        date: startedAt.toISOString().slice(0, 10),
        startedAt,
        endedAt: new Date(startedAt.getTime() + 60_000),
      };
    });
    await db.insert(workout).values(rows);
    await apply(u, [m.workout({ startedAt: at('19:00') })]);

    const want = [...rows]
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime() || (a.id < b.id ? 1 : -1))
      .map((r) => r.id);
    const got: string[] = [];
    const sizes: number[] = [];
    let before: string | null = null;
    do {
      const page = await listWorkouts(u, before ? WorkoutCursor.parse(before) : null, NOW);
      got.push(...page.items.map((w) => w.id));
      sizes.push(page.items.length);
      before = page.next;
    } while (before);
    expect(sizes).toEqual([WORKOUTS_PAGE, WORKOUTS_PAGE, 5]);
    expect(got).toEqual(want);

    // A plain startedAt: everything that started before it.
    const plain = await listWorkouts(u, { startedAt: rows[7].startedAt, id: null }, NOW);
    expect(plain.items).toHaveLength(7);
    expect(plain.next).toBeNull();
  });

  it('exactly one full page has no next', async () => {
    const u = await user();
    await db.insert(workout).values(
      Array.from({ length: WORKOUTS_PAGE }, (_, i) => ({
        id: uuidv7(),
        userId: u,
        kind: 'other' as const,
        date: DAY,
        startedAt: new Date(Date.parse(at('10:00')) - i * 60_000),
        endedAt: new Date(at('10:30')),
      })),
    );
    const page = await listWorkouts(u, null, NOW);
    expect(page.items).toHaveLength(WORKOUTS_PAGE);
    expect(page.next).toBeNull();
  });
});
