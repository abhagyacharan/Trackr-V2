import { describe, expect, it } from 'vitest';
import { computePrs, type PrInputSet } from '@/modules/lifts/pr';
import type { Mutation } from '@/modules/sync/schema';
import type { SetDto } from '@/modules/today/types';
import { DATE, bootstrap, exercise, setDto, vid } from './fixtures.test-util';
import { applyMutations, existingExerciseFor, previewPr } from './view';

const at = (h: number) => `${DATE}T${String(h).padStart(2, '0')}:00:00.000Z`;
const upsert = (s: Omit<SetDto, 'prKind' | 'firstLog'>): Mutation => ({
  type: 'set.upsert',
  mid: vid(),
  set: s,
});

describe('previewPr', () => {
  it('is a first log, with no PR, when the exercise has no earlier session', () => {
    const ex = exercise({ bestByReps: { 5: 60_000 }, bestE1rmG: 70_000 });
    const s = {
      id: vid(),
      exerciseId: ex.id,
      date: DATE,
      weightG: 200_000,
      reps: 5,
      loggedAt: at(10),
    };
    expect(previewPr(ex, [], s)).toEqual({ prKind: null, firstLog: true });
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
