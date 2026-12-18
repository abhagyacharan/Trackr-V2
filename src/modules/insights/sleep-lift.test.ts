import { describe, expect, it } from 'vitest';
import type { StatSet } from '@/modules/progress/lift-stats';
import { addDays } from '@/modules/today/dates';
import { computeSleepLift } from './sleep-lift';
import type { HealthPoint } from './types';

const START = '2026-09-01';

let n = 0;
const set = (date: string, weightG: number, reps: number): StatSet => {
  n += 1;
  return { id: `s${String(n).padStart(4, '0')}`, date, weightG, reps, prKind: null };
};

/** A day of training: one set of 1 rep, so e1RM = weight × 31/30. */
type Day = { weightG: number; sleepMin: number | null };

/** Training every other day from START, with the night before each in `health`. */
function build(list: Day[]): { sets: StatSet[]; health: HealthPoint[] } {
  const sets: StatSet[] = [];
  const health: HealthPoint[] = [];
  list.forEach((d, i) => {
    const date = addDays(START, i * 2);
    sets.push(set(date, d.weightG, 1));
    health.push({ date, sleepMin: d.sleepMin, hrvMs: null, restingHr: null });
  });
  return { sets, health };
}

const flat = (count: number, sleepMin: number | null = null): Day[] =>
  Array.from({ length: count }, () => ({ weightG: 100_000, sleepMin }));

describe('computeSleepLift', () => {
  it('is null for a reps-only lift (no e1RM day)', () => {
    const sets = Array.from({ length: 20 }, (_, i) => set(addDays(START, i), 0, 10));
    const health = sets.map((s) => ({ date: s.date, sleepMin: 420, hrvMs: null, restingHr: null }));
    expect(computeSleepLift({ sets, health })).toBeNull();
  });

  it('is null for a lift only done for more than 12 reps', () => {
    const sets = [set(START, 40_000, 15)];
    expect(computeSleepLift({ sets, health: [] })).toBeNull();
  });

  it('needs data with no sets of sleep', () => {
    const { sets } = build(flat(20));
    expect(computeSleepLift({ sets, health: [] })).toEqual({ state: 'need', have: 0, need: 12 });
  });

  it('counts only days with 5 earlier training days and a night before', () => {
    // 10 days, all with sleep: days 6..10 qualify (5), the first 5 have no trend
    const { sets, health } = build(flat(10, 420));
    expect(computeSleepLift({ sets, health })).toEqual({ state: 'need', have: 5, need: 12 });
  });

  it('needs 6 days in each half, even with 12 or more in total', () => {
    // 5 warm-up days, then 14 days all at the same sleep: every one is in the longer half
    const { sets, health } = build([...flat(5), ...flat(14, 420)]);
    expect(computeSleepLift({ sets, health })).toEqual({ state: 'need', have: 14, need: 12 });
  });

  it('shows a clear difference when longer nights go with better top sets', () => {
    // 5 days at 100 kg, then alternate: long night → 104 kg, short night → 99 kg.
    // The trend is the median of the 5 days before, so it stays near 100–104.
    const pattern: Day[] = [];
    for (let i = 0; i < 6; i++) {
      pattern.push({ weightG: 104_000, sleepMin: 480 }, { weightG: 99_000, sleepMin: 360 });
    }
    const { sets, health } = build([...flat(5), ...pattern]);
    const dto = computeSleepLift({ sets, health });
    expect(dto).toMatchObject({
      state: 'shown',
      splitMin: 420,
      longer: { days: 6 },
      shorter: { days: 6 },
      clear: true,
      basedOn: 12,
    });
    if (dto?.state !== 'shown') throw new Error();
    expect(dto.longer.pct).toBeGreaterThan(dto.shorter.pct + 2);
  });

  it('computes pct against the median of the previous 5 training days', () => {
    // trend for the 6th day: median(100, 100, 100, 100, 100) = 100 → 110 kg is +10 %
    const days: Day[] = [...flat(5), { weightG: 110_000, sleepMin: 480 }];
    for (let i = 0; i < 5; i++) days.push({ weightG: 110_000, sleepMin: 480 });
    for (let i = 0; i < 6; i++) days.push({ weightG: 110_000, sleepMin: 300 });
    const dto = computeSleepLift(build(days))!;
    // longer: day 6 +10 %, then days 7..11: trend 100 → 110 rising: (10 + 10 + 10 + 0 + 0 + 0)/6
    expect(dto).toMatchObject({ state: 'shown', longer: { pct: 5, days: 6 } });
    if (dto.state !== 'shown') throw new Error();
    expect(dto.shorter).toEqual({ pct: 0, days: 6 });
    expect(dto.clear).toBe(true);
  });

  it('says no clear difference under 2 %', () => {
    const pattern: Day[] = [];
    for (let i = 0; i < 6; i++) {
      pattern.push({ weightG: 100_500, sleepMin: 470 }, { weightG: 100_000, sleepMin: 370 });
    }
    const dto = computeSleepLift(build([...flat(5), ...pattern]))!;
    expect(dto).toMatchObject({ state: 'shown', clear: false, basedOn: 12 });
  });

  it('splits at the median night: a night equal to it is in the longer half', () => {
    const pattern: Day[] = [];
    // sleeps 400 ×7 and 360 ×6 → median 400; 400 counts as longer
    for (let i = 0; i < 6; i++) pattern.push({ weightG: 100_000, sleepMin: 360 });
    for (let i = 0; i < 7; i++) pattern.push({ weightG: 100_000, sleepMin: 400 });
    const dto = computeSleepLift(build([...flat(5), ...pattern]))!;
    expect(dto).toMatchObject({
      state: 'shown',
      splitMin: 400,
      longer: { days: 7, pct: 0 },
      shorter: { days: 6, pct: 0 },
      clear: false,
    });
  });

  it('skips a day with no e1RM in the trend (a set over 12 reps)', () => {
    const { sets, health } = build([...flat(5), ...flat(12, 420)]);
    sets.push(set(addDays(START, 1), 50_000, 20)); // between days 1 and 2: no estimate
    expect(computeSleepLift({ sets, health })).toEqual({ state: 'need', have: 12, need: 12 });
  });
});
