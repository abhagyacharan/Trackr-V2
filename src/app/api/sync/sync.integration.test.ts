import { and, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { exercise, habit, habitTick, liftSet, workoutDay } from '@/server/db/schema';
import { cleanup } from '../../../../tests/setup/auth-kit';
import {
  addExercise,
  addHabit,
  addSplit,
  getToday,
  m,
  makeUser,
  postSync,
  sync,
  type TestUser,
} from '../../../../tests/setup/lift-kit';
import { uuidv7 } from '../../../../tests/setup/uuidv7';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);
// Profiles default to UTC.
const today = () => todayIn('UTC');
const day = (n: number) => addDays(today(), n);

async function setsOf(u: TestUser, exerciseId: string) {
  return db
    .select({
      id: liftSet.id,
      weightG: liftSet.weightG,
      reps: liftSet.reps,
      prKind: liftSet.prKind,
      firstLog: liftSet.firstLog,
      e1rmG: liftSet.e1rmG,
    })
    .from(liftSet)
    .where(and(eq(liftSet.userId, u.userId), eq(liftSet.exerciseId, exerciseId)))
    .orderBy(liftSet.date, liftSet.loggedAt);
}

async function workoutDayOf(u: TestUser, date: string) {
  const [row] = await db
    .select({ splitDayId: workoutDay.splitDayId })
    .from(workoutDay)
    .where(and(eq(workoutDay.userId, u.userId), eq(workoutDay.date, date)));
  return row;
}

describe('POST /api/sync: access', () => {
  it('answers 401 JSON when signed out', async () => {
    const res = await postSync(null, { mutations: [m.del(uuidv7())] });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('refuses another origin, or no Origin header, with 403', async () => {
    const u = await user();
    const body = { mutations: [m.del(uuidv7())] };
    expect((await postSync(u, body, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await postSync(u, body, { origin: null })).status).toBe(403);
    expect((await postSync(u, body)).status).toBe(200);
  });

  it('refuses an empty batch, more than 100 mutations, or a mutation without a mid', async () => {
    const u = await user();
    expect((await postSync(u, { mutations: [] })).status).toBe(400);
    const many = Array.from({ length: 101 }, () => m.del(uuidv7()));
    expect((await postSync(u, { mutations: many })).status).toBe(400);
    expect((await postSync(u, { mutations: [{ type: 'set.delete', id: uuidv7() }] })).status).toBe(
      400,
    );
  });

  it('limits a user to 60 requests a minute', async () => {
    const u = await user();
    for (let i = 0; i < 60; i++) expect((await postSync(u, {})).status).toBe(400);
    const res = await postSync(u, {});
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('rate_limited');
  });

  it('rejects a malformed mutation by its mid and applies the rest', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Bench press');
    const bad = { ...m.upsert({ exerciseId: ex, date: today(), weightG: 1, reps: 0 }) };
    const good = m.upsert({ exerciseId: ex, date: today(), weightG: 60_000, reps: 5 });
    const r = await sync(u, [bad, good]);
    expect(r.rejected).toEqual([{ id: bad.mid, error: 'invalid' }]);
    expect(r.applied).toEqual([good.mid]);
  });
});

describe('set.upsert and set.delete', () => {
  it('is idempotent: replaying the same batch leaves the same state', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Bench press');
    const batch = [
      m.upsert({ exerciseId: ex, date: day(-2), weightG: 80_000, reps: 5 }),
      m.upsert({ exerciseId: ex, date: today(), weightG: 82_500, reps: 5 }),
      m.choose(today(), null),
    ];
    const first = await sync(u, batch);
    const stateAfterFirst = await setsOf(u, ex);
    const second = await sync(u, batch);
    expect(second.applied).toEqual(first.applied);
    expect(second.rejected).toEqual([]);
    expect(second.sets).toEqual(first.sets);
    expect(await setsOf(u, ex)).toEqual(stateAfterFirst);
    expect(stateAfterFirst).toHaveLength(2);
  });

  it('stores the server PR flags and returns them', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Squat');
    const a = m.upsert({ exerciseId: ex, date: day(-3), weightG: 100_000, reps: 5 });
    const b = m.upsert({ exerciseId: ex, date: day(-3), weightG: 105_000, reps: 5 });
    const c = m.upsert({ exerciseId: ex, date: today(), weightG: 107_500, reps: 5 });
    const r = await sync(u, [a, b, c]);
    expect(r.sets).toEqual([
      { id: a.set.id, prKind: null, firstLog: true },
      // The first day's best set is its PR (spec m5-polish).
      { id: b.set.id, prKind: 'e1rm', firstLog: true },
      { id: c.set.id, prKind: 'both', firstLog: false },
    ]);
    const stored = await setsOf(u, ex);
    expect(stored.map((s) => s.e1rmG)).toEqual([116_667, 122_500, 125_417]);
  });

  it('recomputes PRs after an edit and after a delete', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Deadlift');
    const a = m.upsert({ exerciseId: ex, date: day(-4), weightG: 140_000, reps: 3 });
    const b = m.upsert({ exerciseId: ex, date: day(-2), weightG: 145_000, reps: 3 });
    const c = m.upsert({ exerciseId: ex, date: today(), weightG: 150_000, reps: 3 });
    await sync(u, [a, b, c]);
    expect((await setsOf(u, ex)).map((s) => s.prKind)).toEqual(['e1rm', 'both', 'both']);

    // Edit b above c: c is no longer a PR.
    const edit = m.upsert({ ...b.set, weightG: 155_000 });
    const r = await sync(u, [edit]);
    expect((await setsOf(u, ex)).map((s) => s.prKind)).toEqual(['e1rm', 'both', null]);
    // The answer covers every set from the edited date on.
    expect(r.sets.map((s) => s.id)).toEqual([b.set.id, c.set.id]);
    expect(r.sets[1].prKind).toBeNull();

    // Delete a: b becomes the first log (and its day's best); c (150) does not beat b (155).
    const del = await sync(u, [m.del(a.set.id)]);
    expect(del.sets.map((s) => [s.id, s.prKind, s.firstLog])).toEqual([
      [b.set.id, 'e1rm', true],
      [c.set.id, null, false],
    ]);
    // Delete b: c is now the first log.
    await sync(u, [m.del(b.set.id)]);
    expect(await setsOf(u, ex)).toEqual([
      expect.objectContaining({ id: c.set.id, prKind: 'e1rm', firstLog: true }),
    ]);
  });

  it('moves a set to another exercise and recomputes both', async () => {
    const u = await user();
    const ex1 = await addExercise(u.userId, 'Row');
    const ex2 = await addExercise(u.userId, 'Pendlay row');
    const a = m.upsert({ exerciseId: ex1, date: day(-2), weightG: 60_000, reps: 8 });
    const b = m.upsert({ exerciseId: ex1, date: today(), weightG: 65_000, reps: 8 });
    await sync(u, [a, b]);
    expect((await setsOf(u, ex1))[1].prKind).toBe('both');
    await sync(u, [m.upsert({ ...a.set, exerciseId: ex2 })]);
    expect(await setsOf(u, ex1)).toEqual([
      expect.objectContaining({ id: b.set.id, firstLog: true, prKind: 'e1rm' }),
    ]);
    expect((await setsOf(u, ex2)).map((s) => s.id)).toEqual([a.set.id]);
  });

  it('treats deleting a missing set as applied', async () => {
    const u = await user();
    const d = m.del(uuidv7());
    const r = await sync(u, [d]);
    expect(r).toEqual({ applied: [d.mid], rejected: [], sets: [] });
  });

  it('rejects a missing exercise as not_found and keeps going', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Curl');
    const missing = m.upsert({ exerciseId: uuidv7(), date: today(), weightG: 10_000, reps: 10 });
    const ok = m.upsert({ exerciseId: ex, date: today(), weightG: 10_000, reps: 10 });
    const r = await sync(u, [missing, ok]);
    expect(r.rejected).toEqual([{ id: missing.mid, error: 'not_found' }]);
    expect(r.applied).toEqual([ok.mid]);
  });

  it('accepts dates from 2000-01-01 to today + 1 and rejects the rest', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Press');
    const okDates = ['2000-01-01', day(1)];
    const badDates = ['1999-12-31', day(2)];
    const muts = [...okDates, ...badDates].map((date) =>
      m.upsert({ exerciseId: ex, date, weightG: 40_000, reps: 5 }),
    );
    const r = await sync(u, [...muts, m.choose(day(2), null)]);
    expect(r.applied).toEqual([muts[0].mid, muts[1].mid]);
    expect(r.rejected.map((x) => x.error)).toEqual([
      'invalid_date',
      'invalid_date',
      'invalid_date',
    ]);
  });

  it('records the next-up day on a new workout day, and never overwrites a chosen one', async () => {
    const u = await user();
    const ex = await addExercise(u.userId, 'Bench press');
    const [push, pull] = await addSplit(u.userId, [
      { name: 'Push', exerciseIds: [ex] },
      { name: 'Pull' },
      { name: 'Legs' },
    ]);
    await sync(u, [m.upsert({ exerciseId: ex, date: day(-3), weightG: 60_000, reps: 5 })]);
    expect((await workoutDayOf(u, day(-3)))?.splitDayId).toBe(push);
    await sync(u, [m.upsert({ exerciseId: ex, date: day(-1), weightG: 60_000, reps: 5 })]);
    expect((await workoutDayOf(u, day(-1)))?.splitDayId).toBe(pull);
    // Chosen first: kept when the first set arrives.
    await sync(u, [
      m.choose(today(), push),
      m.upsert({ exerciseId: ex, date: today(), weightG: 60_000, reps: 5 }),
    ]);
    expect((await workoutDayOf(u, today()))?.splitDayId).toBe(push);
  });
});

describe('exercise.adopt', () => {
  it('adopts a catalogue exercise and logs a set on it in one batch; a replay is harmless', async () => {
    const u = await user();
    const adopt = m.adopt('incline-dumbbell-press');
    const set = m.upsert({ exerciseId: adopt.id, date: today(), weightG: 30_000, reps: 10 });
    const r = await sync(u, [adopt, set]);
    expect(r.applied).toEqual([adopt.mid, set.mid]);
    expect(r.sets).toEqual([{ id: set.set.id, prKind: 'e1rm', firstLog: true }]);
    const [row] = await db.select().from(exercise).where(eq(exercise.id, adopt.id));
    expect(row).toMatchObject({
      userId: u.userId,
      name: 'Incline dumbbell press',
      nameKey: 'incline dumbbell press',
      kind: 'weights',
      perDumbbell: true,
      muscle: 'chest',
      subgroup: 'upper',
      catalogKey: 'incline-dumbbell-press',
    });

    const again = await sync(u, [adopt, set]);
    expect(again.applied).toEqual([adopt.mid, set.mid]);
    expect(await db.select().from(exercise).where(eq(exercise.userId, u.userId))).toHaveLength(1);
  });

  it('rejects an unknown catalogue key and a name the user already has', async () => {
    const u = await user();
    await addExercise(u.userId, '  bench   PRESS ');
    const unknown = m.adopt('not-a-lift');
    const taken = m.adopt('bench-press');
    const r = await sync(u, [unknown, taken]);
    expect(r.rejected).toEqual([
      { id: unknown.mid, error: 'not_found' },
      { id: taken.mid, error: 'exercise_exists' },
    ]);
  });

  it('brings back an archived exercise of that name, so /api/today lists it again', async () => {
    const u = await user();
    const archived = await addExercise(u.userId, 'Bench press', { archived: true });
    expect((await getToday(u, today())).body.data?.exercises.map((e) => e.id)).not.toContain(
      archived,
    );
    const adopt = m.adopt('bench-press');
    const r = await sync(u, [adopt]);
    expect(r.rejected).toEqual([{ id: adopt.mid, error: 'exercise_exists' }]);
    const listed = (await getToday(u, today())).body.data?.exercises ?? [];
    expect(listed.find((e) => e.id === archived)).toMatchObject({ archived: false });
    expect(await db.select().from(exercise).where(eq(exercise.userId, u.userId))).toHaveLength(1);
  });
});

describe('day.choose', () => {
  it('sets, changes and clears the day for a date', async () => {
    const u = await user();
    const [a, b] = await addSplit(u.userId, [{ name: 'Upper' }, { name: 'Lower' }]);
    await sync(u, [m.choose(today(), b)]);
    expect((await workoutDayOf(u, today()))?.splitDayId).toBe(b);
    expect((await getToday(u, today())).body.data?.chosenDayId).toBe(b);
    await sync(u, [m.choose(today(), a)]);
    expect((await workoutDayOf(u, today()))?.splitDayId).toBe(a);
    await sync(u, [m.choose(today(), null)]);
    expect((await workoutDayOf(u, today()))?.splitDayId).toBeNull();
  });

  it('keeps a trained day: another day for a date with sets is rejected', async () => {
    const u = await user();
    const [a, b] = await addSplit(u.userId, [{ name: 'Upper' }, { name: 'Lower' }]);
    const ex = await addExercise(u.userId, 'Bench press');
    await sync(u, [
      m.choose(today(), a),
      m.upsert({ exerciseId: ex, date: today(), weightG: 60_000, reps: 5 }),
    ]);
    const same = m.choose(today(), a);
    const other = m.choose(today(), b);
    const r = await sync(u, [same, other]);
    expect(r.applied).toEqual([same.mid]);
    expect(r.rejected).toEqual([{ id: other.mid, error: 'day_trained' }]);
    expect((await workoutDayOf(u, today()))?.splitDayId).toBe(a);
    // A date with no sets can still change.
    await sync(u, [m.choose(day(-1), a)]);
    await sync(u, [m.choose(day(-1), b)]);
    expect((await workoutDayOf(u, day(-1)))?.splitDayId).toBe(b);
  });
});

async function ticksOf(habitId: string) {
  const rows = await db
    .select({ userId: habitTick.userId, date: habitTick.date })
    .from(habitTick)
    .where(eq(habitTick.habitId, habitId))
    .orderBy(habitTick.date);
  return rows;
}

describe('habit.tick', () => {
  it('ticks and unticks a date; a replay of either is harmless', async () => {
    const u = await user();
    const h = await addHabit(u.userId, 'Water');
    const on = m.tick(h, today());
    const onYesterday = m.tick(h, day(-1));
    let r = await sync(u, [on, onYesterday]);
    expect(r).toEqual({ applied: [on.mid, onYesterday.mid], rejected: [], sets: [] });
    expect(await ticksOf(h)).toEqual([
      { userId: u.userId, date: day(-1) },
      { userId: u.userId, date: today() },
    ]);

    // The same batch again, and a fresh tick of a ticked date: nothing changes.
    r = await sync(u, [on, onYesterday, m.tick(h, today())]);
    expect(r.rejected).toEqual([]);
    expect(await ticksOf(h)).toHaveLength(2);

    const off = m.tick(h, today(), false);
    r = await sync(u, [off, off, m.tick(h, day(-5), false)]);
    expect(r.applied).toHaveLength(3);
    expect(await ticksOf(h)).toEqual([{ userId: u.userId, date: day(-1) }]);

    // Tick, untick, tick in one batch ends ticked (order kept).
    await sync(u, [m.tick(h, today()), m.tick(h, today(), false), m.tick(h, today())]);
    expect((await ticksOf(h)).map((t) => t.date)).toEqual([day(-1), today()]);
  });

  it('checks the date like the other mutations', async () => {
    const u = await user();
    const h = await addHabit(u.userId, 'Stretch');
    const ok = [m.tick(h, '2000-01-01'), m.tick(h, day(1))];
    const bad = [m.tick(h, '1999-12-31'), m.tick(h, day(2), false)];
    const r = await sync(u, [...ok, ...bad]);
    expect(r.applied).toEqual(ok.map((x) => x.mid));
    expect(r.rejected).toEqual(bad.map((x) => ({ id: x.mid, error: 'invalid_date' })));
  });

  it('rejects an archived habit as not_found, ticking or unticking, and keeps its ticks', async () => {
    const u = await user();
    const h = await addHabit(u.userId, 'Creatine');
    await sync(u, [m.tick(h, day(-1))]);
    await db.update(habit).set({ archivedAt: new Date() }).where(eq(habit.id, h));
    const tick = m.tick(h, today());
    const untick = m.tick(h, day(-1), false);
    const r = await sync(u, [tick, untick]);
    expect(r.rejected).toEqual([
      { id: tick.mid, error: 'not_found' },
      { id: untick.mid, error: 'not_found' },
    ]);
    expect(await ticksOf(h)).toEqual([{ userId: u.userId, date: day(-1) }]);
  });

  it('rejects a malformed tick as invalid', async () => {
    const u = await user();
    const h = await addHabit(u.userId, 'Protein');
    const noDone: Record<string, unknown> = m.tick(h, today());
    delete noDone.done;
    const r = await sync(u, [noDone]);
    expect(r.rejected).toEqual([{ id: noDone.mid, error: 'invalid' }]);
  });
});

describe('ownership: user B against user A', () => {
  it('cannot tick or untick A’s habit; same answer as a missing habit', async () => {
    const a = await user();
    const b = await user();
    const hA = await addHabit(a.userId, 'Water');
    await sync(a, [m.tick(hA, today())]);
    const onA = m.tick(hA, day(-1));
    const offA = m.tick(hA, today(), false);
    const missing = m.tick(uuidv7(), today());
    const r = await sync(b, [onA, offA, missing]);
    expect(r.applied).toEqual([]);
    expect(r.rejected).toEqual([
      { id: onA.mid, error: 'not_found' },
      { id: offA.mid, error: 'not_found' },
      { id: missing.mid, error: 'not_found' },
    ]);
    expect(await ticksOf(hA)).toEqual([{ userId: a.userId, date: today() }]);
  });

  it('cannot change or delete A’s data through any mutation; not-owned answers like missing', async () => {
    const a = await user();
    const b = await user();
    const exA = await addExercise(a.userId, 'Bench press');
    const [dayA] = await addSplit(a.userId, [{ name: 'Push', exerciseIds: [exA] }]);
    const setA = m.upsert({ exerciseId: exA, date: today(), weightG: 100_000, reps: 5 });
    const adoptedByA = m.adopt('lat-pulldown');
    await sync(a, [setA, adoptedByA]);
    const before = await setsOf(a, exA);
    const exB = await addExercise(b.userId, 'Bench press');

    // B logs on A's exercise: same answer as a missing exercise.
    const onA = m.upsert({ exerciseId: exA, date: today(), weightG: 1, reps: 1 });
    const onMissing = m.upsert({ exerciseId: uuidv7(), date: today(), weightG: 1, reps: 1 });
    // B overwrites A's set id with B's own exercise.
    const overwrite = m.upsert({ ...setA.set, exerciseId: exB, weightG: 1 });
    // B picks A's split day vs a missing one.
    const chooseA = m.choose(today(), dayA);
    const chooseMissing = m.choose(today(), uuidv7());
    // B deletes A's set: like a missing set (applied, nothing happens).
    const delA = m.del(setA.set.id);
    // B adopts with the id of an exercise A adopted.
    const adoptA = m.adopt('lat-pulldown', adoptedByA.id);

    const r = await sync(b, [onA, onMissing, overwrite, chooseA, chooseMissing, delA, adoptA]);
    expect(r.rejected).toEqual([
      { id: onA.mid, error: 'not_found' },
      { id: onMissing.mid, error: 'not_found' },
      { id: overwrite.mid, error: 'not_found' },
      { id: chooseA.mid, error: 'not_found' },
      { id: chooseMissing.mid, error: 'not_found' },
      { id: adoptA.mid, error: 'id_taken' },
    ]);
    expect(r.applied).toEqual([delA.mid]);
    expect(r.sets).toEqual([]);

    expect(await setsOf(a, exA)).toEqual(before);
    const owners = await db
      .select({ userId: exercise.userId })
      .from(exercise)
      .where(eq(exercise.id, adoptedByA.id));
    expect(owners).toEqual([{ userId: a.userId }]);
    expect(await setsOf(b, exB)).toEqual([]);
  });

  it('deleting a user removes their exercises, split, workout days, sets and habits', async () => {
    const u = await makeUser([], []);
    const ex = await addExercise(u.userId, 'Bench press');
    await addSplit(u.userId, [{ name: 'Push', exerciseIds: [ex] }]);
    const h = await addHabit(u.userId, 'Water');
    await sync(u, [
      m.upsert({ exerciseId: ex, date: today(), weightG: 60_000, reps: 5 }),
      m.tick(h, today()),
    ]);
    await cleanup([u.userId], [u.ip]);
    expect(await db.select().from(habit).where(eq(habit.userId, u.userId))).toEqual([]);
    expect(await db.select().from(habitTick).where(eq(habitTick.userId, u.userId))).toEqual([]);
    expect(await db.select().from(liftSet).where(eq(liftSet.userId, u.userId))).toEqual([]);
    expect(await db.select().from(exercise).where(eq(exercise.userId, u.userId))).toEqual([]);
    expect(await db.select().from(workoutDay).where(eq(workoutDay.userId, u.userId))).toEqual([]);
  });
});
