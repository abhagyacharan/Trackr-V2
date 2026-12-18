import { describe, expect, it } from 'vitest';
import { addDays } from '@/modules/today/dates';
import {
  bestByReps,
  bestOf,
  bestSetOf,
  changeOver4Weeks,
  chartPoints,
  dayBests,
  lastPrDate,
  liftMetric,
  liftSummary,
  prCount,
  spark,
  type StatSet,
} from './lift-stats';

const TODAY = '2026-12-13';
const ago = (n: number) => addDays(TODAY, -n);

let n = 0;
const set = (
  date: string,
  weightG: number,
  reps: number,
  prKind: StatSet['prKind'] = null,
): StatSet => {
  n += 1;
  return {
    id: `s${String(n).padStart(4, '0')}`,
    date,
    weightG,
    reps,
    prKind,
    loggedAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}.${n}Z`,
  };
};

describe('liftMetric', () => {
  it('is reps for a bodyweight lift only ever done at 0 g', () => {
    expect(liftMetric('bodyweight', [set(TODAY, 0, 10), set(TODAY, 0, 12)])).toBe('reps');
  });
  it('is e1rm for a bodyweight lift with any added weight', () => {
    expect(liftMetric('bodyweight', [set(TODAY, 0, 10), set(TODAY, 10_000, 6)])).toBe('e1rm');
  });
  it('is e1rm for weights, even at 0 g', () => {
    expect(liftMetric('weights', [set(TODAY, 0, 10)])).toBe('e1rm');
  });
});

describe('dayBests', () => {
  it('takes the best Epley estimate per day, ignoring sets over 12 reps', () => {
    const a = set(ago(2), 100_000, 5); // 116 667
    const b = set(ago(2), 60_000, 20); // over 12: ignored for e1RM
    const c = set(ago(1), 90_000, 10); // 120 000
    const d = set(ago(1), 100_000, 3); // 110 000
    const days = dayBests([c, a, b, d], 'e1rm');
    expect(days).toEqual([
      { date: ago(2), value: 116_667, pr: false, bestSetId: a.id },
      { date: ago(1), value: 120_000, pr: false, bestSetId: c.id },
    ]);
  });

  it('gives a day of only 13+ rep sets no value, its heaviest set as best', () => {
    const a = set(ago(1), 40_000, 15);
    const b = set(ago(1), 50_000, 13);
    expect(dayBests([a, b], 'e1rm')).toEqual([
      { date: ago(1), value: null, pr: false, bestSetId: b.id },
    ]);
  });

  it('takes most reps per day for the reps metric', () => {
    const a = set(ago(1), 0, 12);
    const b = set(ago(1), 0, 15, 'reps');
    expect(dayBests([a, b], 'reps')).toEqual([
      { date: ago(1), value: 15, pr: true, bestSetId: b.id },
    ]);
  });

  it('weights a bodyweight lift with added weight by that weight (e1rm)', () => {
    const plain = set(ago(1), 0, 12); // 0 g: no estimate
    const loaded = set(ago(1), 20_000, 6); // 24 000
    const days = dayBests([plain, loaded], liftMetric('bodyweight', [plain, loaded]));
    expect(days).toEqual([{ date: ago(1), value: 24_000, pr: false, bestSetId: loaded.id }]);
  });

  it('drops unloaded days of a loaded bodyweight lift from points, spark, change and best', () => {
    const sets = [
      set(ago(40), 0, 12), // unloaded only: no value
      set(ago(10), 10_000, 6), // 12 000
      set(ago(5), 0, 15), // unloaded only
      set(ago(2), 0, 10), // unloaded only
    ];
    const metric = liftMetric('bodyweight', sets);
    expect(metric).toBe('e1rm');
    const days = dayBests(sets, metric);
    expect(days.map((d) => d.value)).toEqual([null, 12_000, null, null]);
    expect(days[3].bestSetId).toBe(sets[3].id); // still in the history
    expect(chartPoints(days, 'all', TODAY)).toEqual([{ date: ago(10), value: 12_000, pr: false }]);
    expect(spark(days)).toEqual([12_000]);
    expect(bestOf(days)).toEqual({ value: 12_000, date: ago(10) });
    // the 0 g day 40 days ago has no value, so nothing counts in the 28 days before
    expect(changeOver4Weeks(days, TODAY)).toBe('new');
    expect(bestByReps(sets)).toEqual([
      { reps: 6, weightG: 10_000, date: ago(10), repsDone: 6 },
      { reps: 10, weightG: 0, date: ago(2), repsDone: 10 },
      { reps: 12, weightG: 0, date: ago(40), repsDone: 12 },
      { reps: '13+', weightG: 0, date: ago(5), repsDone: 15 },
    ]);
  });

  it('marks a day as a PR day if any set that day has a PR kind', () => {
    const days = dayBests(
      [set(ago(3), 50_000, 5), set(ago(2), 50_000, 5), set(ago(2), 40_000, 8, 'reps')],
      'e1rm',
    );
    expect(days.map((d) => d.pr)).toEqual([false, true]);
  });

  it('breaks a tie by the earlier set', () => {
    const first = set(ago(1), 60_000, 5);
    const second = set(ago(1), 60_000, 5);
    expect(bestSetOf([second, first], 'e1rm')?.id).toBe(first.id);
    expect(bestSetOf([], 'e1rm')).toBeNull();
  });
});

describe('chartPoints', () => {
  const days = dayBests(
    [
      set(ago(400), 50_000, 5),
      set(ago(364), 55_000, 5),
      set(ago(365), 52_000, 5),
      set(ago(91), 60_000, 5),
      set(ago(90), 62_000, 5, 'e1rm'),
      set(ago(1), 70_000, 15), // no value: not a point
      set(TODAY, 65_000, 5),
    ],
    'e1rm',
  );

  it('keeps the last 91 days for 3M', () => {
    expect(chartPoints(days, '3m', TODAY).map((p) => p.date)).toEqual([ago(90), TODAY]);
    expect(chartPoints(days, '3m', TODAY)[0]).toMatchObject({ pr: true, value: 72_333 });
  });
  it('keeps the last 365 days for 1Y', () => {
    expect(chartPoints(days, '1y', TODAY).map((p) => p.date)).toEqual([
      ago(364),
      ago(91),
      ago(90),
      TODAY,
    ]);
  });
  it('keeps every day with a value for All', () => {
    expect(chartPoints(days, 'all', TODAY)).toHaveLength(6);
  });
});

describe('bestOf', () => {
  it('gives the highest value and the first date it was reached', () => {
    const days = dayBests(
      [set(ago(5), 100_000, 5), set(ago(3), 100_000, 5), set(ago(1), 90_000, 5)],
      'e1rm',
    );
    expect(bestOf(days)).toEqual({ value: 116_667, date: ago(5) });
  });
  it('is null with no value', () => {
    expect(bestOf(dayBests([set(ago(1), 50_000, 20)], 'e1rm'))).toBeNull();
    expect(bestOf([])).toBeNull();
  });
});

describe('bestByReps', () => {
  it('lists only rep counts done, heaviest weight and first date, then 13+', () => {
    const rows = bestByReps([
      set(ago(9), 60_000, 5),
      set(ago(8), 62_500, 5),
      set(ago(7), 62_500, 5),
      set(ago(6), 70_000, 1),
      set(ago(5), 30_000, 15),
      set(ago(4), 35_000, 13),
      set(ago(3), 20_000, 20),
      set(ago(2), 40_000, 12),
    ]);
    expect(rows).toEqual([
      { reps: 1, weightG: 70_000, date: ago(6), repsDone: 1 },
      { reps: 5, weightG: 62_500, date: ago(8), repsDone: 5 },
      { reps: 12, weightG: 40_000, date: ago(2), repsDone: 12 },
      { reps: '13+', weightG: 35_000, date: ago(4), repsDone: 13 },
    ]);
  });
  it('breaks a 13+ tie at the same weight by more reps, then the earlier date', () => {
    expect(
      bestByReps([set(ago(5), 30_000, 15), set(ago(4), 30_000, 18), set(ago(3), 30_000, 18)]),
    ).toEqual([{ reps: '13+', weightG: 30_000, date: ago(4), repsDone: 18 }]);
  });
  it('is empty with no sets', () => {
    expect(bestByReps([])).toEqual([]);
  });
});

describe('changeOver4Weeks', () => {
  const days = (sets: StatSet[]) => dayBests(sets, 'e1rm');

  it('is the best of the last 28 days minus the best of the 28 before', () => {
    const d = days([
      set(ago(55), 90_000, 1), // earlier window, its first day: 93 000
      set(ago(30), 95_000, 1), // 98 167: earlier window best
      set(ago(27), 96_000, 1), // last window, its first day: 99 200
      set(ago(3), 100_000, 1), // 103 333: last window best
      set(ago(1), 80_000, 1),
    ]);
    expect(changeOver4Weeks(d, TODAY)).toEqual({ delta: 103_333 - 98_167 });
  });

  it('can be negative or zero', () => {
    expect(
      changeOver4Weeks(days([set(ago(40), 100_000, 1), set(ago(2), 90_000, 1)]), TODAY),
    ).toEqual({ delta: 93_000 - 103_333 });
    expect(
      changeOver4Weeks(days([set(ago(40), 90_000, 1), set(ago(2), 90_000, 1)]), TODAY),
    ).toEqual({ delta: 0 });
  });

  it('is new when nothing in the 28 days before (a gap before counts as nothing)', () => {
    expect(changeOver4Weeks(days([set(ago(5), 50_000, 5)]), TODAY)).toBe('new');
    // logged long ago, then a gap of more than 4 weeks: still 'new'
    expect(changeOver4Weeks(days([set(ago(56), 60_000, 5), set(ago(5), 50_000, 5)]), TODAY)).toBe(
      'new',
    );
  });

  it('is null when nothing in the last 28 days', () => {
    expect(changeOver4Weeks(days([set(ago(28), 50_000, 5)]), TODAY)).toBeNull();
    expect(changeOver4Weeks([], TODAY)).toBeNull();
  });

  it('ignores days with no value (13+ reps only)', () => {
    expect(
      changeOver4Weeks(days([set(ago(40), 50_000, 5), set(ago(2), 60_000, 15)]), TODAY),
    ).toBeNull();
  });

  it('works on reps for bodyweight', () => {
    const d = dayBests([set(ago(35), 0, 10), set(ago(3), 0, 12)], 'reps');
    expect(changeOver4Weeks(d, TODAY)).toEqual({ delta: 2 });
  });
});

describe('spark', () => {
  it('gives the last 8 days with a value, oldest first', () => {
    const sets = Array.from({ length: 10 }, (_, i) => set(ago(10 - i), 0, i + 1));
    expect(spark(dayBests(sets, 'reps'))).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it('gives fewer when fewer days are logged, skipping days with no value', () => {
    expect(
      spark(
        dayBests([set(ago(3), 30_000, 1), set(ago(2), 30_000, 20), set(ago(1), 33_000, 1)], 'e1rm'),
      ),
    ).toEqual([31_000, 34_100]);
  });
});

describe('lastPrDate and prCount', () => {
  it('reads the server PR flags', () => {
    const sets = [
      set(ago(9), 50_000, 5),
      set(ago(6), 55_000, 5, 'e1rm'),
      set(ago(4), 50_000, 8, 'both'),
      set(ago(4), 40_000, 10, 'reps'),
      set(ago(1), 50_000, 5),
    ];
    expect(lastPrDate(sets)).toBe(ago(4));
    expect(prCount(sets)).toBe(3);
    expect(lastPrDate([set(ago(1), 1, 1)])).toBeNull();
  });
});

describe('liftSummary', () => {
  const ex = {
    id: 'e1',
    name: 'Pull-ups',
    kind: 'bodyweight' as const,
    perDumbbell: false,
    muscle: 'back' as const,
  };

  it('builds a bodyweight reps row', () => {
    const s = liftSummary(
      ex,
      [set(ago(40), 0, 8), set(ago(10), 0, 10, 'reps'), set(ago(2), 0, 9)],
      TODAY,
    );
    expect(s).toEqual({
      ...ex,
      metric: 'reps',
      best: 10,
      change: { delta: 2 },
      spark: [8, 10, 9],
      lastPrDate: ago(10),
      lastLogged: ago(2),
      prCount: 1,
      stalledSince: null,
    });
  });

  it('gives best null when no set counts for e1RM', () => {
    const s = liftSummary({ ...ex, kind: 'weights' }, [set(ago(2), 20_000, 15)], TODAY);
    expect(s).toMatchObject({
      metric: 'e1rm',
      best: null,
      change: null,
      spark: [],
      lastLogged: ago(2),
    });
  });
});
