import { describe, expect, it } from 'vitest';
import { computePrs, type PrInputSet } from '@/modules/lifts/pr';
import type { Mutation } from '@/modules/sync/schema';
import type { SetDto, TodayBootstrap } from '@/modules/today/types';
import { DATE, bootstrap, exercise, setDto, vid } from './fixtures.test-util';
import { applyMutations, existingExerciseFor, previewPr } from './view';

const at = (h: number) => `${DATE}T${String(h).padStart(2, '0')}:00:00.000Z`;
const upsert = (s: Omit<SetDto, 'prKind' | 'firstLog'>): Mutation => ({
  type: 'set.upsert',
  mid: vid(),
  set: s,
});

describe('previewPr', () => {
  it("is a first log when the exercise has no earlier session, and a PR when it is the day's best", () => {
    const ex = exercise({ bestByReps: { 5: 60_000 }, bestE1rmG: 70_000 });
    const s = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 200_000,
      reps: 5,
      loggedAt: at(10),
    };
    expect(previewPr(ex, [], s)).toEqual({ prKind: 'e1rm', firstLog: true });
    const top = setDto({ exerciseId: ex.id, weightG: 220_000, reps: 5, loggedAt: at(9) });
    expect(previewPr(ex, [top], s)).toEqual({ prKind: null, firstLog: true });
  });

  it('agrees with computePrs on the first day (same function)', () => {
    const ex = exercise();
    const day: [number, number][] = [
      [20_000, 10],
      [60_000, 5],
      [80_000, 3],
      [80_000, 3],
      [100_000, 15],
      [0, 20],
    ];
    const sets = day.map(([weightG, reps], i) => ({
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG,
      reps,
      loggedAt: at(8 + i),
    }));
    const server = computePrs(sets);
    for (const s of sets) {
      const others = sets.filter((o) => o.id !== s.id).map((o) => setDto(o));
      const r = server.find((x) => x.id === s.id)!;
      expect(previewPr(ex, others, s)).toEqual({ prKind: r.prKind, firstLog: r.firstLog });
    }
  });

  it('agrees with computePrs over a history summarised as bests', () => {
    // History: 80 × 5 and 100 × 1 on an earlier date, then today's sets in order.
    const history: PrInputSet[] = [
      { id: 'h1', date: '2026-12-10', loggedAt: '2026-12-10T10:00:00Z', weightG: 80_000, reps: 5 },
      { id: 'h2', date: '2026-12-10', loggedAt: '2026-12-10T10:05:00Z', weightG: 100_000, reps: 1 },
    ];
    const cases: [number, number][] = [
      [82_500, 5], // heavier at 5: reps + e1rm
      [80_000, 5], // equal: nothing
      [70_000, 8], // new rep count, e1rm 88 667 < 103 333: nothing
      [90_000, 8], // e1rm 114 000 > 103 333: e1rm only (8 reps is a new count)
      [0, 20], // 0 g, no earlier 0 g sets: nothing
    ];
    for (const [weightG, reps] of cases) {
      const ex = exercise({
        lastSession: { date: '2026-12-10', sets: [] },
        bestByReps: { 5: 80_000, 1: 100_000 },
        bestE1rmG: computePrs(history).reduce((m, r) => Math.max(m, r.e1rmG ?? 0), 0),
      });
      const s = { id: 'n', exerciseId: ex.id, date: DATE, weightG, reps, loggedAt: at(10) };
      const server = computePrs([...history, s]).find((r) => r.id === 'n')!;
      expect(previewPr(ex, [], s)).toEqual({ prKind: server.prKind, firstLog: server.firstLog });
    }
  });

  it("counts today's earlier sets, but not later ones or the set itself", () => {
    const ex = exercise({
      lastSession: { date: '2026-12-10', sets: [] },
      bestByReps: { 5: 80_000 },
      bestE1rmG: 93_333,
    });
    const earlier = setDto({ exerciseId: ex.id, weightG: 85_000, reps: 5, loggedAt: at(9) });
    const later = setDto({ exerciseId: ex.id, weightG: 95_000, reps: 5, loggedAt: at(11) });
    const s = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 90_000,
      reps: 5,
      loggedAt: at(10),
    };
    expect(previewPr(ex, [earlier, later], s).prKind).toBe('both');
    const beaten = { ...s, weightG: 84_000 };
    expect(previewPr(ex, [earlier, later], beaten).prKind).toBeNull();
  });

  it('gives a reps PR at 0 g for more reps than earlier 0 g sets', () => {
    const ex = exercise({
      kind: 'bodyweight',
      lastSession: { date: '2026-12-10', sets: [] },
      bestByReps: { 10: 0 },
      bestE1rmG: 0,
    });
    const s = { id: vid(), exerciseId: ex.id, date: DATE, weightG: 0, reps: 12, loggedAt: at(10) };
    expect(previewPr(ex, [], s).prKind).toBe('reps');
  });
});

describe('applyMutations', () => {
  it('moves the first day PR to a heavier set logged later, and back when it is deleted', () => {
    const ex = exercise();
    const a = setDto({ exerciseId: ex.id, loggedAt: at(9), prKind: 'e1rm', firstLog: true });
    const boot = bootstrap({ exercises: [ex], todaySets: [a], trainedToday: true });
    const b = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 80_000,
      reps: 5,
      loggedAt: at(10),
    };
    const out = applyMutations(boot, [upsert(b)]);
    expect(out.todaySets.map((s) => [s.id, s.prKind, s.firstLog])).toEqual([
      [a.id, null, true],
      [b.id, 'e1rm', true],
    ]);
    const back = applyMutations(boot, [upsert(b), { type: 'set.delete', mid: vid(), id: b.id }]);
    expect(back.todaySets.map((s) => [s.id, s.prKind])).toEqual([[a.id, 'e1rm']]);
  });

  it("keeps the server's flags for an exercise when its queued sets are all answered", () => {
    const ex = exercise();
    const a = setDto({ exerciseId: ex.id, loggedAt: at(9), prKind: 'e1rm', firstLog: true });
    const boot = bootstrap({ exercises: [ex], todaySets: [a], trainedToday: true });
    const b = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 80_000,
      reps: 5,
      loggedAt: at(10),
    };
    const serverFlags = new Map([
      [a.id, { prKind: null, firstLog: true }],
      [b.id, { prKind: 'e1rm' as const, firstLog: true }],
    ]);
    const out = applyMutations(boot, [upsert(b)], { serverFlags });
    expect(out.todaySets.map((s) => [s.id, s.prKind])).toEqual([
      [a.id, null],
      [b.id, 'e1rm'],
    ]);
  });

  it('leaves exercises with earlier sessions to the preview (day 2 as before)', () => {
    const ex = exercise({
      lastSession: { date: '2026-12-10', sets: [] },
      bestByReps: { 5: 80_000 },
      bestE1rmG: 93_333,
    });
    const boot = bootstrap({ exercises: [ex] });
    const low = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 60_000,
      reps: 5,
      loggedAt: at(9),
    };
    const out = applyMutations(boot, [upsert(low)]);
    expect(out.todaySets.map((s) => [s.prKind, s.firstLog])).toEqual([[null, false]]);
  });

  it('adds, edits and deletes sets on the date, keeping logged order', () => {
    const ex = exercise();
    const a = setDto({ exerciseId: ex.id, loggedAt: at(9), firstLog: true });
    const boot = bootstrap({ exercises: [ex], todaySets: [a], trainedToday: true });
    const b = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 70_000,
      reps: 5,
      loggedAt: at(10),
    };
    const out = applyMutations(boot, [
      upsert(b),
      upsert({ ...a, weightG: 65_000 }),
      { type: 'set.delete', mid: vid(), id: b.id },
    ]);
    expect(out.todaySets.map((s) => [s.id, s.weightG])).toEqual([[a.id, 65_000]]);
    expect(boot.todaySets[0].weightG).toBe(60_000); // input untouched
  });

  it('moves a set to another date out of this one', () => {
    const ex = exercise();
    const a = setDto({ exerciseId: ex.id });
    const out = applyMutations(bootstrap({ exercises: [ex], todaySets: [a] }), [
      upsert({ ...a, date: '2026-12-13' }),
    ]);
    expect(out.todaySets).toEqual([]);
    expect(out.trainedToday).toBe(false);
  });

  it('adds an adopted catalogue exercise, unless the user has one with that name', () => {
    const boot = bootstrap();
    const id = vid();
    const out = applyMutations(boot, [
      { type: 'exercise.adopt', mid: vid(), id, catalogKey: 'bench-press' },
    ]);
    expect(out.exercises).toMatchObject([
      { id, name: 'Bench press', catalogKey: 'bench-press', lastSession: null },
    ]);

    const own = exercise({ name: 'bench PRESS' });
    const same = applyMutations(bootstrap({ exercises: [own] }), [
      { type: 'exercise.adopt', mid: vid(), id: vid(), catalogKey: 'bench-press' },
    ]);
    expect(same.exercises).toEqual([own]);
    expect(existingExerciseFor(same, 'bench-press')?.id).toBe(own.id);
  });

  it('day.choose sets the chosen day and next up follows it', () => {
    const days = [
      { id: vid(), name: 'Push', isRest: false, position: 0, exerciseIds: [], lastTrained: null },
      { id: vid(), name: 'Pull', isRest: false, position: 1, exerciseIds: [], lastTrained: null },
    ];
    const boot = bootstrap({
      splitDays: days,
      nextUp: { dayId: days[0].id, isRest: false, trainAnyway: null },
    });
    const out = applyMutations(boot, [
      { type: 'day.choose', mid: vid(), date: DATE, splitDayId: days[1].id },
    ]);
    expect(out.chosenDayId).toBe(days[1].id);
    expect(out.nextUp.dayId).toBe(days[1].id);
    const other = applyMutations(boot, [
      { type: 'day.choose', mid: vid(), date: '2026-12-13', splitDayId: days[1].id },
    ]);
    expect(other.chosenDayId).toBeNull();
  });

  it('the first set of the date records next up (or Train anyway on Rest) as the server does', () => {
    const rest = {
      id: vid(),
      name: 'Rest',
      isRest: true,
      position: 0,
      exerciseIds: [],
      lastTrained: null,
    };
    const legs = {
      id: vid(),
      name: 'Legs',
      isRest: false,
      position: 1,
      exerciseIds: [],
      lastTrained: null,
    };
    const ex = exercise();
    const boot = bootstrap({
      splitDays: [rest, legs],
      exercises: [ex],
      nextUp: { dayId: rest.id, isRest: true, trainAnyway: legs.id },
    });
    const out = applyMutations(boot, [
      upsert({ id: vid(), exerciseId: ex.id, date: DATE, weightG: 1, reps: 1, loggedAt: at(10) }),
    ]);
    expect(out.chosenDayId).toBe(legs.id);
    expect(out.nextUp).toEqual({ dayId: legs.id, isRest: false, trainAnyway: null });
    expect(out.splitDays[1].lastTrained).toBe(DATE);
  });

  it("gives queued sets the preview's flags and server-listed sets the server's", () => {
    const ex = exercise({
      lastSession: { date: '2026-12-10', sets: [] },
      bestByReps: { 5: 80_000 },
      bestE1rmG: 93_333,
    });
    const s = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 85_000,
      reps: 5,
      loggedAt: at(10),
    };
    const boot = bootstrap({ exercises: [ex] });
    expect(applyMutations(boot, [upsert(s)]).todaySets[0].prKind).toBe('both');
    const server = new Map([[s.id, { prKind: null, firstLog: false }]]);
    expect(
      applyMutations(boot, [upsert(s)], { serverFlags: server }).todaySets[0].prKind,
    ).toBeNull();
  });
});

describe('applyMutations: a rename', () => {
  const day = (name: string, position: number, isRest = false) => ({
    id: vid(),
    name,
    isRest,
    position,
    exerciseIds: [],
    lastTrained: null,
  });
  const [push, pull, rest] = [day('Push', 0), day('Pull', 1), day('Rest', 2, true)];
  const ex = exercise();
  const boot = bootstrap({
    splitDays: [push, pull, rest],
    chosenDayId: push.id,
    nextUp: { dayId: push.id, isRest: false, trainAnyway: null },
    exercises: [ex],
    todaySets: [setDto({ exerciseId: ex.id, loggedAt: at(10) })],
  });
  const rename = (splitDayId: string | null | undefined, startedAt = at(9)): Mutation => ({
    type: 'workout.upsert',
    mid: vid(),
    workout: {
      id: vid(),
      kind: 'weights',
      name: 'Full body',
      startedAt,
      endedAt: at(11),
      pauses: [],
      ...(splitDayId === undefined ? {} : { splitDayId }),
    },
  });

  it('moves the day to another split day, or gives it up without moving next up', () => {
    const moved = applyMutations(boot, [rename(pull.id)]);
    expect(moved).toMatchObject({ chosenDayId: pull.id, nextUp: { dayId: pull.id } });
    expect(moved.splitDays[1].lastTrained).toBe(DATE);
    expect(applyMutations(boot, [rename(null)])).toMatchObject({
      chosenDayId: null,
      nextUp: { dayId: push.id },
    });
  });

  it('does nothing without a day, on another date, or for a day that is not a training day', () => {
    for (const m of [
      rename(undefined),
      rename(pull.id, '2026-12-01T09:00:00.000Z'),
      rename(rest.id),
      rename(vid()),
    ]) {
      expect(applyMutations(boot, [m]).chosenDayId).toBe(push.id);
    }
  });

  it('a first set after it does not record the day, also once the server has the rename', () => {
    const empty = { ...boot, chosenDayId: null, todaySets: [] };
    const first = upsert({
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 60_000,
      reps: 5,
      loggedAt: at(10),
    });
    expect(applyMutations(empty, [first]).chosenDayId).toBe(push.id);
    expect(applyMutations(empty, [rename(null), first]).chosenDayId).toBeNull();
    const workout = {
      id: vid(),
      kind: 'weights' as const,
      name: 'Full body',
      date: DATE,
      startedAt: at(9),
      endedAt: null,
      pauses: [],
    };
    expect(applyMutations({ ...empty, workout }, [first]).chosenDayId).toBeNull();
  });
});

describe('applyMutations: habit ticks', () => {
  const habit = (over: { id?: string; doneToday?: boolean } = {}) => ({
    id: over.id ?? vid(),
    name: 'Creatine',
    position: 0,
    doneToday: over.doneToday ?? false,
  });
  const tick = (habitId: string, done: boolean, date = DATE): Mutation => ({
    type: 'habit.tick',
    mid: vid(),
    habitId,
    date,
    done,
  });

  it("ticks and unticks the date's habit, the last tick winning", () => {
    const a = habit();
    const b = habit({ doneToday: true });
    const boot = bootstrap({ habits: [a, b] });
    const out = applyMutations(boot, [tick(a.id, true), tick(b.id, false)]);
    expect(out.habits.map((h) => h.doneToday)).toEqual([true, false]);
    expect(applyMutations(boot, [tick(a.id, true), tick(a.id, false)]).habits[0].doneToday).toBe(
      false,
    );
    expect(boot.habits[0].doneToday).toBe(false); // input untouched
  });

  it('ignores ticks of another date and of habits the bootstrap does not list', () => {
    const a = habit();
    const boot = bootstrap({ habits: [a] });
    const out = applyMutations(boot, [tick(a.id, true, '2026-12-13'), tick(vid(), true)]);
    expect(out.habits).toBe(boot.habits);
  });
});

describe('applyMutations: the week (streak)', () => {
  const MON = DATE; // 2026-12-14 is a Monday: the fixture week starts on it
  const at10 = (date: string) => `${date}T10:00:00.000Z`;
  const newSet = (exerciseId: string, date: string) => ({
    id: vid(),
    exerciseId,
    date,
    weightG: 60_000,
    reps: 5,
    loggedAt: at10(date),
  });

  it("adds the bootstrap's date once, however many sets it gets", () => {
    const ex = exercise();
    const boot = bootstrap({
      exercises: [ex],
      week: { start: MON, gymDates: [], streakBefore: 2 },
    });
    const out = applyMutations(boot, [upsert(newSet(ex.id, MON)), upsert(newSet(ex.id, MON))]);
    expect(out.week).toEqual({ start: MON, gymDates: [MON], streakBefore: 2 });
  });

  it('adds another date of the week (a past day logged from 2c), sorted, but not other weeks', () => {
    const ex = exercise();
    const wed = '2026-12-16';
    const boot = bootstrap({
      date: wed,
      exercises: [ex],
      week: { start: MON, gymDates: [wed], streakBefore: 0 },
    });
    const out = applyMutations(boot, [
      upsert(newSet(ex.id, '2026-12-15')),
      upsert(newSet(ex.id, '2026-12-13')), // last week's Sunday
      upsert(newSet(ex.id, '2026-12-21')), // next week's Monday
    ]);
    expect(out.week.gymDates).toEqual(['2026-12-15', wed]);
  });

  it("removes the bootstrap's date when its last set is deleted or moved away", () => {
    const ex = exercise();
    const a = setDto({ exerciseId: ex.id, date: MON });
    const b = setDto({ exerciseId: ex.id, date: MON });
    const boot = bootstrap({
      exercises: [ex],
      todaySets: [a, b],
      trainedToday: true,
      week: { start: MON, gymDates: [MON], streakBefore: 0 },
    });
    const one = applyMutations(boot, [{ type: 'set.delete', mid: vid(), id: a.id }]);
    expect(one.week.gymDates).toEqual([MON]);
    const none = applyMutations(boot, [
      { type: 'set.delete', mid: vid(), id: a.id },
      upsert({ ...b, date: '2026-12-15' }),
    ]);
    expect(none.week.gymDates).toEqual(['2026-12-15']);
  });

  it('removes another date only when this overlay added it and its set went', () => {
    const ex = exercise();
    const tue = '2026-12-15';
    const wed = '2026-12-16';
    const boot = bootstrap({
      date: wed,
      exercises: [ex],
      week: { start: MON, gymDates: [MON], streakBefore: 0 },
    });
    const s = newSet(ex.id, tue);
    const out = applyMutations(boot, [upsert(s), { type: 'set.delete', mid: vid(), id: s.id }]);
    expect(out.week).toBe(boot.week); // unchanged: Tuesday came and went
    // Monday came from the server: its other sets are not known here, so it stays.
    const kept = applyMutations(boot, [{ type: 'set.delete', mid: vid(), id: vid() }]);
    expect(kept.week.gymDates).toEqual([MON]);
  });
});

describe('applyMutations (workouts)', () => {
  const at = (time: string) => `${DATE}T${time}:00.000Z`;
  const put = (id: string, startedAt: string, endedAt: string | null = null): Mutation => ({
    type: 'workout.upsert',
    mid: vid(),
    workout: { id, kind: 'weights', startedAt, endedAt, pauses: [] },
  });

  it('starts, replaces by a later start, finishes, undoes and deletes the running one', () => {
    const [a, b] = [vid(), vid()];
    const run = (...muts: Mutation[]) => applyMutations(bootstrap(), muts).workout?.id ?? null;
    const start = put(a, at('18:00'));
    const end = put(a, at('18:00'), at('19:00'));
    expect(run(start)).toBe(a);
    expect(run(start, put(b, at('18:30')))).toBe(b);
    expect(run(put(b, at('18:30')), start)).toBe(b);
    expect(run(start, end)).toBeNull();
    expect(run(start, end, start)).toBe(a);
    expect(run(start, { type: 'workout.delete', mid: vid(), id: a })).toBeNull();
  });

  it('leaves the running one alone for other mutations, and a copy without the field reads null', () => {
    const w = applyMutations(bootstrap(), [put(vid(), at('18:00'))]);
    const tick: Mutation = {
      type: 'habit.tick',
      mid: vid(),
      habitId: vid(),
      date: DATE,
      done: true,
    };
    expect(applyMutations(w, [tick]).workout).toBe(w.workout);
    const old = { ...bootstrap(), workout: undefined } as unknown as TodayBootstrap;
    expect(applyMutations(old, [tick]).workout).toBeNull();
  });
});
