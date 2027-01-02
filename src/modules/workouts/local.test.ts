import { describe, expect, it } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import { bootstrap, DATE, exercise, setDto, vid } from '@/modules/offline/fixtures.test-util';
import type { SplitDayDto } from '@/modules/today/types';
import {
  inputOf,
  knownSets,
  localRow,
  localSummary,
  mergeRows,
  reduceWorkouts,
  setsTouch,
  storedWorkout,
  type LocalSource,
} from './local';
import type { WorkoutDto, WorkoutRow, WorkoutSummary } from './types';

const at = (time: string, date = DATE) => `${date}T${time}:00.000Z`;
const ctx = { timeZone: 'Europe/London', sets: [] };

const workout = (over: Partial<WorkoutDto> = {}): WorkoutDto => ({
  id: vid(),
  kind: 'weights',
  date: DATE,
  startedAt: at('18:00'),
  endedAt: null,
  pauses: [],
  ...over,
});
const upsert = (w: WorkoutDto): Mutation => ({
  type: 'workout.upsert',
  mid: vid(),
  workout: inputOf(w),
});
const day = (over: Partial<SplitDayDto> = {}): SplitDayDto => ({
  id: vid(),
  name: 'Push',
  isRest: false,
  position: 0,
  exerciseIds: [],
  lastTrained: null,
  ...over,
});
const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  ...workout({ endedAt: at('19:00') }),
  title: 'Push',
  activeMs: 3_600_000,
  sets: 3,
  totalG: 1_000,
  prs: 0,
  avgBpm: 121,
  ...over,
});
const source = (over: Partial<LocalSource> = {}): LocalSource => ({
  boots: [],
  mutations: [],
  ...over,
});

describe('storedWorkout', () => {
  it('clips pauses, closes an open one at the finish, and caps the finish', () => {
    const pauses = [
      { from: at('17:50'), to: at('18:05') },
      { from: at('18:10'), to: at('18:10') },
      { from: at('18:20'), to: null },
    ];
    expect(storedWorkout(workout({ pauses, endedAt: at('18:30') }), DATE)).toMatchObject({
      endedAt: at('18:30'),
      pauses: [
        { from: at('18:00'), to: at('18:05') },
        { from: at('18:20'), to: at('18:30') },
      ],
    });
    expect(storedWorkout(workout({ endedAt: at('23:00', '2026-12-20') }), DATE).endedAt).toBe(
      at('18:00', '2026-12-15'),
    );
    expect(storedWorkout(workout({ endedAt: at('18:00') }), DATE).endedAt).toBe(
      `${DATE}T18:00:00.001Z`,
    );
  });
});

describe('reduceWorkouts', () => {
  it('a later start takes over: the other ends at its last set, else at that start', () => {
    const a = workout();
    const b = workout({ startedAt: at('19:00') });
    const sets = [{ loggedAt: at('18:40') }, { loggedAt: at('18:20') }, { loggedAt: at('19:10') }];
    const out = reduceWorkouts(a, [upsert(b)], { ...ctx, sets });
    expect(out.running?.id).toBe(b.id);
    expect(out.changed.get(a.id)?.endedAt).toBe(at('18:40'));
    expect(reduceWorkouts(a, [upsert(b)], ctx).changed.get(a.id)?.endedAt).toBe(at('19:00'));
  });

  it('an older start arriving late ends itself, and the newer keeps running', () => {
    const a = workout({ startedAt: at('17:00') });
    const b = workout();
    const out = reduceWorkouts(b, [upsert(a)], ctx);
    expect(out.running).toBe(b);
    expect(out.changed.get(a.id)?.endedAt).toBe(at('18:00'));
  });

  it('works out the date in the time zone and keeps it while the start stays', () => {
    const late = workout({ startedAt: at('23:30') });
    const out = reduceWorkouts(null, [upsert(late)], { ...ctx, timeZone: 'Asia/Kolkata' });
    expect(out.running?.date).toBe('2026-12-15');
    const again = reduceWorkouts(late, [upsert(late)], { ...ctx, timeZone: 'Asia/Kolkata' });
    expect(again.running?.date).toBe(DATE);
  });

  it('deletes', () => {
    const a = workout();
    const out = reduceWorkouts(a, [{ type: 'workout.delete', mid: vid(), id: a.id }], ctx);
    expect(out.running).toBeNull();
    expect(out.changed.get(a.id)).toBeNull();
  });
});

describe('knownSets', () => {
  it('joins the days, a summary and the queue; the last thing done to a set counts', () => {
    const e = exercise();
    const a = setDto({ exerciseId: e.id, loggedAt: at('18:10') });
    const b = setDto({ exerciseId: e.id, loggedAt: at('18:05'), prKind: 'reps' });
    const c = setDto({ exerciseId: e.id, loggedAt: at('18:20') });
    const next = '2026-12-15';
    const queued = {
      id: vid(),
      exerciseId: e.id,
      date: next,
      weightG: 1,
      reps: 1,
      loggedAt: at('00:10', next),
    };
    const muts: Mutation[] = [
      { type: 'set.delete', mid: vid(), id: a.id },
      { type: 'set.upsert', mid: vid(), set: a }, // undone
      { type: 'set.upsert', mid: vid(), set: queued },
      { type: 'set.delete', mid: vid(), id: c.id },
    ];
    const out = knownSets([bootstrap({ todaySets: [a] })], muts, [b, c]);
    expect(out.map((s) => s.id)).toEqual([b.id, a.id, queued.id]);
    expect(out[0].prKind).toBe('reps');
  });
});

describe('localRow and localSummary', () => {
  const press = exercise({ name: 'Press', perDumbbell: true });
  const pushUp = exercise({ name: 'Push-up', kind: 'bodyweight' });
  const push = day();
  const sets = [
    setDto({
      exerciseId: press.id,
      weightG: 20_000,
      reps: 6,
      prKind: 'e1rm',
      loggedAt: at('18:10'),
    }),
    setDto({ exerciseId: pushUp.id, weightG: 10_000, reps: 20, loggedAt: at('18:20') }),
    setDto({ exerciseId: press.id, weightG: 10_000, reps: 5, loggedAt: at('20:00') }), // outside
  ];
  const boot = bootstrap({
    splitDays: [push],
    chosenDayId: push.id,
    exercises: [press, pushUp],
    todaySets: sets,
  });
  const w = workout({ endedAt: at('19:00') });

  it('counts both dumbbells, leaves bodyweight out of the total, and takes only sets inside', () => {
    expect(localRow(w, source({ boots: [boot] }), 0)).toEqual({
      ...w,
      title: 'Push',
      activeMs: 3_600_000,
      sets: 2,
      totalG: 240_000,
      prs: 1,
      muscles: { chest: 2 },
      avgBpm: null,
    });
    // both ends count
    const edges = workout({ startedAt: at('18:10'), endedAt: at('18:20') });
    expect(localRow(edges, source({ boots: [boot] }), 0).sets).toBe(2);
  });

  it('its own name comes first, and an upsert without one keeps it', () => {
    const named = { ...w, name: 'Full body' };
    expect(localRow(named, source({ boots: [boot] }), 0).title).toBe('Full body');
    // Sent by a copy that does not know the name: the server's row has it.
    const known = row({ id: w.id, name: 'Full body', title: 'Full body' });
    expect(localRow(w, source({ boots: [boot], baseRow: known }), 0)).toMatchObject({
      name: 'Full body',
      title: 'Full body',
    });
    expect(reduceWorkouts({ ...named, endedAt: null }, [upsert(w)], ctx).changed.get(w.id)).toEqual(
      named,
    );
    expect(inputOf(named).name).toBe('Full body');
    expect(inputOf(w)).not.toHaveProperty('name');
  });

  it("a lift's first day is not a counted PR; sets count per muscle", () => {
    const chest = { ...press, muscle: 'chest' as const };
    const first = sets.map((s) => ({ ...s, firstLog: true }));
    const b = {
      ...boot,
      exercises: [chest, { ...pushUp, muscle: null }],
      todaySets: first,
    };
    expect(localRow(w, source({ boots: [b] }), 0)).toMatchObject({
      prs: 0,
      muscles: { chest: 1, none: 1 },
    });
  });

  it('bests hold every set known here, later ones and the server’s too', () => {
    const later = bootstrap({
      date: '2026-12-20',
      exercises: [{ ...press, bestByReps: { 6: 22_500, 8: 15_000 } }],
    });
    const base = {
      ...localSummary(w, source({ boots: [boot] }), 0),
      bests: { [press.id]: { 6: 21_000, 12: 12_500 } },
    };
    expect(localSummary(w, source({ boots: [later, boot], base }), 0).bests![press.id]).toEqual({
      6: 22_500,
      8: 15_000,
      12: 12_500,
    });
  });

  it('a Rest day or no recorded day: Weight training', () => {
    const rest = bootstrap({ splitDays: [{ ...push, isRest: true }], chosenDayId: push.id });
    expect(localRow(w, source({ boots: [rest] }), 0).title).toBe('Weight training');
    expect(localRow(w, source(), 0).title).toBe('Weight training');
  });

  it("keeps the server's numbers when the day is not on the phone; new times drop the average", () => {
    const known = row({ id: w.id, sets: 18, totalG: 9_000, prs: 2 });
    const moved = { ...w, endedAt: at('18:50') };
    expect(localRow(moved, source({ baseRow: known }), 0)).toMatchObject({
      title: 'Push',
      sets: 18,
      totalG: 9_000,
      prs: 2,
      avgBpm: null,
      activeMs: 3_000_000,
    });
    expect(localRow(w, source({ baseRow: known }), 0).avgBpm).toBe(121);
  });

  it('a summary has the sets in order, the exercises as of that date, and the last one before', () => {
    const last = { date: '2026-12-07', sets: [setDto({ exerciseId: press.id })] };
    const withHistory = { ...boot, exercises: [pushUp, { ...press, lastSession: last }] };
    const older = row({ startedAt: at('18:00', '2026-12-01') });
    const before = row({ startedAt: at('18:00', '2026-12-07') });
    const rows = [
      row({ startedAt: at('18:00', '2026-12-20') }),
      row({ title: 'Pull', startedAt: at('18:00', '2026-12-10') }),
      older,
      before,
      row({ kind: 'running', title: 'Running', startedAt: at('08:00') }),
    ];
    const s = localSummary(w, source({ boots: [withHistory], rows }), 0);
    expect(s.previous).toBe(before);
    expect(s.previousUnknown).toBeUndefined();
    expect(s.sets.map((x) => x.id)).toEqual([sets[0].id, sets[1].id]);
    expect(s.exercises.map((e) => e.name)).toEqual(['Press', 'Push-up']);
    expect(s.exercises[0]).toMatchObject({ lastSession: last, bestByReps: { 6: 20_000 } });
    expect(s.heart).toMatchObject({ state: 'waiting', series: [] });
  });

  it('knows there is no earlier one only from a complete list', () => {
    expect(localSummary(w, source({ boots: [boot] }), 0).previousUnknown).toBe(true);
    const s = localSummary(w, source({ boots: [boot], rows: [], rowsComplete: true }), 0);
    expect(s.previous).toBeNull();
    expect(s.previousUnknown).toBeUndefined();
  });

  it('heart: none and denied when known, the stored readings only while the times stay', () => {
    const state = (over: Partial<LocalSource>) => localSummary(w, source(over), 0).heart.state;
    expect(state({ heartGranted: null })).toBe('none');
    expect(state({ heartGranted: false })).toBe('denied');
    expect(state({ heartGranted: true })).toBe('waiting');
    expect(state({})).toBe('waiting');
    const base: WorkoutSummary = {
      ...localSummary(w, source({ boots: [boot] }), 0),
      heart: { state: 'sparse', avg: 120, max: 150, caloriesKcal: null, stepS: 15, series: [] },
    };
    expect(localSummary(w, source({ base }), 0).heart).toBe(base.heart);
    const moved = { ...w, endedAt: at('18:50') };
    expect(localSummary(moved, source({ base }), 0).heart).toMatchObject({
      state: 'waiting',
      avg: null,
    });
  });

  it('a set after midnight counts, and its day is no earlier session', () => {
    const next = '2026-12-15';
    const night = workout({ startedAt: at('23:30'), endedAt: at('00:40', next) });
    const a = setDto({ exerciseId: press.id, loggedAt: at('23:40') });
    const b = setDto({ exerciseId: pushUp.id, date: next, loggedAt: at('00:10', next) });
    const tomorrow = bootstrap({
      date: next,
      exercises: [{ ...pushUp, lastSession: { date: DATE, sets: [a] } }],
      todaySets: [b],
    });
    const today = bootstrap({ exercises: [press], todaySets: [a] });
    const s = localSummary(night, source({ boots: [tomorrow, today] }), 0);
    expect(s.sets.map((x) => x.id)).toEqual([a.id, b.id]);
    expect(s.exercises.find((e) => e.id === pushUp.id)?.lastSession).toBeNull();
  });

  it('setsTouch: a queued set inside it, or one of its own', () => {
    const s = localSummary(w, source({ boots: [boot] }), 0);
    const put = (loggedAt: string, id = vid()): Mutation => ({
      type: 'set.upsert',
      mid: vid(),
      set: { id, exerciseId: press.id, date: DATE, weightG: 1, reps: 1, loggedAt },
    });
    expect(setsTouch(s, [put(at('18:30'))])).toBe(true);
    expect(setsTouch(s, [put(at('20:30'))])).toBe(false);
    expect(setsTouch(s, [{ type: 'set.delete', mid: vid(), id: sets[0].id }])).toBe(true);
    expect(setsTouch(s, [{ type: 'set.delete', mid: vid(), id: vid() }])).toBe(false);
  });
});

describe('mergeRows', () => {
  const rows = [row({ startedAt: at('18:00') }), row({ startedAt: at('18:00', '2026-12-10') })];
  const make = (w: WorkoutDto) => ({ ...row(), ...w });

  it('puts changed ones in their place, newest first, and drops deleted and running ones', () => {
    const fresh = workout({ startedAt: at('20:00'), endedAt: at('21:00') });
    const merged = mergeRows(rows, false, new Map([[fresh.id, fresh]]), null, make);
    expect(merged.map((r) => r.id)).toEqual([fresh.id, rows[0].id, rows[1].id]);
    expect(mergeRows(rows, false, new Map([[rows[0].id, null]]), null, make)).toEqual([rows[1]]);
    expect(mergeRows(rows, false, new Map(), rows[1].id, make)).toEqual([rows[0]]);
  });

  it('one older than the last row waits for its page while there are more', () => {
    const old = workout({
      startedAt: at('18:00', '2026-11-01'),
      endedAt: at('19:00', '2026-11-01'),
    });
    const changed = new Map([[old.id, old]]);
    expect(mergeRows(rows, true, changed, null, make)).toHaveLength(2);
    expect(mergeRows(rows, false, changed, null, make)).toHaveLength(3);
  });
});
