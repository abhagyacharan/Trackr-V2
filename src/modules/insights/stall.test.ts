import { describe, expect, it } from 'vitest';
import type { StatSet } from '@/modules/progress/lift-stats';
import { addDays } from '@/modules/today/dates';
import { computeStall } from './stall';
import type { HealthPoint } from './types';

const TODAY = '2026-12-18';
const ago = (n: number) => addDays(TODAY, -n);

let n = 0;
const set = (
  date: string,
  weightG: number,
  reps: number,
  prKind: StatSet['prKind'] = null,
): StatSet => {
  n += 1;
  return { id: `s${String(n).padStart(4, '0')}`, date, weightG, reps, prKind };
};

/** One set per day at the given days ago: 100 kg × reps. */
const days = (agos: number[], reps = 5, weightG = 100_000): StatSet[] =>
  agos.map((a) => set(ago(a), weightG, reps));

/** Health for the given days ago with fixed values. */
const health = (agos: number[], sleepMin: number | null, hrvMs = 40, restingHr = 55) =>
  agos.map((a): HealthPoint => ({ date: ago(a), sleepMin, hrvMs, restingHr }));

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const WINDOW = range(0, 20);
const PREV = range(21, 41);

/** A stalled e1RM lift: PR 30 days ago, 2 days a week in prev, 4 in the window. */
const stalledSets = () => [
  set(ago(30), 100_000, 5, 'e1rm'),
  ...days([24, 27, 33, 36, 39]),
  ...days([2, 6, 10, 14]),
];

const base = { today: TODAY, metric: 'e1rm' as const, health: null, steps: null };

describe('computeStall: is the lift stalled', () => {
  it('is stalled with 4 days in the window, no PR in it, and days before', () => {
    const dto = computeStall({ ...base, sets: stalledSets() })!;
    expect(dto).not.toBeNull();
    expect(dto.window).toEqual({ from: ago(20), to: TODAY });
    expect(dto.prev).toEqual({ from: ago(41), to: ago(21) });
    expect(dto.lastPr).toEqual({ date: ago(30), value: 116_667 });
    expect(dto.basedOn).toEqual({ days: 42, liftDays: 10, nights: 0 });
  });

  it('is not stalled with a PR in the window', () => {
    const sets = [...stalledSets(), set(ago(1), 110_000, 5, 'both')];
    expect(computeStall({ ...base, sets })).toBeNull();
  });

  it('is not stalled with only 3 days in the window', () => {
    const sets = [set(ago(30), 100_000, 5, 'e1rm'), ...days([2, 6, 10])];
    expect(computeStall({ ...base, sets })).toBeNull();
  });

  it('is not stalled for a new lift with nothing before the window', () => {
    const sets = days([1, 4, 8, 12, 16, 20]);
    expect(computeStall({ ...base, sets })).toBeNull();
  });

  it('is not stalled with a PR of any kind in the window (a reps PR on an e1RM lift)', () => {
    const sets = [...stalledSets(), set(ago(1), 100_000, 3, 'reps')];
    expect(computeStall({ ...base, sets })).toBeNull();
  });

  it('takes the latest PR of any kind as lastPr, valued by the metric', () => {
    // a reps PR 25 days ago (on top of the e1RM PR 30 days ago)
    const sets = [...stalledSets(), set(ago(25), 80_000, 8, 'reps')];
    expect(computeStall({ ...base, sets })!.lastPr).toEqual({ date: ago(25), value: 101_333 });
  });

  it('falls back to the best so far when the PR day has no value by the metric', () => {
    // a reps PR with 15 reps (no e1RM over 12 reps) 25 days ago
    const sets = [...stalledSets(), set(ago(25), 60_000, 15, 'reps')];
    expect(computeStall({ ...base, sets })!.lastPr).toEqual({ date: ago(25), value: 116_667 });
  });

  it('counts the window from today back 21 days, sets after today ignored', () => {
    const sets = [...stalledSets(), set(addDays(TODAY, 1), 200_000, 5, 'e1rm')];
    expect(computeStall({ ...base, sets })).not.toBeNull();
  });

  it('gives a null lastPr when the lift never had one', () => {
    const sets = [...days([30]), ...days([2, 6, 10, 14])];
    expect(computeStall({ ...base, sets })!.lastPr).toBeNull();
  });

  it('works for a reps-only lift with reps PRs', () => {
    const sets = [
      set(ago(40), 0, 12, 'reps'),
      ...days([25], 10, 0),
      ...days([2, 6, 10, 14], 11, 0),
      set(ago(3), 0, 10),
    ];
    const dto = computeStall({ ...base, metric: 'reps', sets })!;
    expect(dto.lastPr).toEqual({ date: ago(40), value: 12 });
    expect(dto.changed).toEqual([{ key: 'sessions', before: 0.7, now: 1.7 }]);
    expect(dto.same).toEqual(['reps']);
    // the reps row averages the top set of each day: prev 12 and 10 → 11; window 11 ×4 (and 10)
  });

  it('a reps lift with an e1rm-kind PR in the window is not stalled either', () => {
    const sets = [
      set(ago(40), 0, 12, 'reps'),
      ...days([25], 10, 0),
      ...days([2, 6, 10, 14], 11, 0),
      set(ago(3), 0, 10, 'e1rm'),
    ];
    expect(computeStall({ ...base, metric: 'reps', sets })).toBeNull();
  });

  it('a reps lift with a reps PR in the window is not stalled', () => {
    const sets = [
      set(ago(40), 0, 12, 'reps'),
      ...days([2, 6, 10], 11, 0),
      set(ago(1), 0, 13, 'reps'),
    ];
    expect(computeStall({ ...base, metric: 'reps', sets })).toBeNull();
  });
});

describe('computeStall: what changed', () => {
  it('reports sessions a week and top-set reps', () => {
    // prev: 2 days at 5 reps; window: 5 days at 8 reps (top set = best e1RM)
    const sets = [
      ...days([25, 30]),
      set(ago(30), 60_000, 12), // lighter set: not the top set
      ...days([1, 3, 6, 10, 14], 8, 90_000),
    ];
    const dto = computeStall({ ...base, sets })!;
    expect(dto.changed).toEqual([
      { key: 'sessions', before: 0.7, now: 1.7 },
      { key: 'reps', before: 5, now: 8 },
    ]);
    expect(dto.same).toEqual([]);
    expect(dto.fitbit).toBe(false);
  });

  it('says nothing changed when every row is within its threshold', () => {
    const sets = [...days([22, 25, 28, 31]), ...days([1, 4, 8, 12], 6)];
    const h = [...health(WINDOW, 420, 40, 55), ...health(PREV, 430, 42, 54)];
    const steps = [...WINDOW, ...PREV].map((a) => ({ date: ago(a), steps: 8000 }));
    const dto = computeStall({ ...base, sets, health: h, steps })!;
    expect(dto.changed).toEqual([]);
    expect(dto.same).toEqual(['sleep', 'sessions', 'reps', 'rhr', 'hrv', 'steps']);
    expect(dto.fitbit).toBe(true);
    expect(dto.basedOn).toEqual({ days: 42, liftDays: 8, nights: 42 });
  });

  it('reports Fitbit rows past their thresholds, in order', () => {
    const sets = [...days([22, 25, 28, 31]), ...days([1, 4, 8, 12])];
    const h = [...health(WINDOW, 380, 35, 59), ...health(PREV, 425, 40, 55)];
    const steps = [
      ...WINDOW.map((a) => ({ date: ago(a), steps: 6000 })),
      ...PREV.map((a) => ({ date: ago(a), steps: 8000 })),
    ];
    const dto = computeStall({ ...base, sets, health: h, steps })!;
    expect(dto.changed).toEqual([
      { key: 'sleep', before: 425, now: 380 },
      { key: 'rhr', before: 55, now: 59 },
      { key: 'hrv', before: 40, now: 35 },
      { key: 'steps', before: 8000, now: 6000 },
    ]);
    expect(dto.same).toEqual(['sessions', 'reps']);
  });

  it('keeps just-under-threshold Fitbit moves as the same', () => {
    const sets = [...days([22, 25, 28, 31]), ...days([1, 4, 8, 12])];
    // sleep −19 min, hrv −9 %, rhr +2
    const h = [...health(WINDOW, 401, 36.4, 57), ...health(PREV, 420, 40, 55)];
    const steps = [
      ...WINDOW.map((a) => ({ date: ago(a), steps: 8600 })), // −14 %
      ...PREV.map((a) => ({ date: ago(a), steps: 10_000 })),
    ];
    const dto = computeStall({ ...base, sets, health: h, steps })!;
    expect(dto.changed).toEqual([]);
  });

  it('checks no Fitbit rows without Fitbit', () => {
    const dto = computeStall({ ...base, sets: stalledSets() })!;
    expect(dto.fitbit).toBe(false);
    expect([...dto.changed.map((r) => r.key), ...dto.same].sort()).toEqual(['reps', 'sessions']);
  });

  it('leaves out a Fitbit row with fewer than 7 values in either window', () => {
    const sets = [...days([22, 25, 28, 31]), ...days([1, 4, 8, 12])];
    const h = [
      ...health(range(0, 5), 300), // 6 nights in the window
      ...health(range(6, 20), null), // HRV and RHR still there
      ...health(PREV, 450),
    ];
    const steps = range(0, 6).map((a) => ({ date: ago(a), steps: 9000 })); // none in prev
    const dto = computeStall({ ...base, sets, health: h, steps })!;
    const keys = [...dto.changed.map((r) => r.key), ...dto.same];
    expect(keys).not.toContain('sleep');
    expect(keys).not.toContain('steps');
    expect(keys).toContain('hrv');
    expect(keys).toContain('rhr');
    expect(dto.fitbit).toBe(true);
    expect(dto.basedOn.nights).toBe(6 + 21);
  });

  it('leaves out the reps row when the 21 days before had no training', () => {
    const sets = [...days([60]), ...days([1, 4, 8, 12])];
    const dto = computeStall({ ...base, sets })!;
    expect(dto.changed).toEqual([{ key: 'sessions', before: 0, now: 1.3 }]);
    expect(dto.same).toEqual([]);
    expect(dto.basedOn.liftDays).toBe(4);
  });
});
