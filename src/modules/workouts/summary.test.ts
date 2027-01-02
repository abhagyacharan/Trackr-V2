import { describe, expect, it } from 'vitest';
import type { ReadyDto, ReadyMetric } from '@/modules/insights/types';
import { exercise, setDto, vid } from '@/modules/offline/fixtures.test-util';
import {
  averageRestMs,
  formatTotal,
  howItWent,
  liftRows,
  newLifts,
  type Reason,
  type SummaryInput,
} from './summary';
import { WORKOUT_TITLES, workoutTitle } from './titles';
import { WORKOUT_KINDS, type WorkoutRow } from './types';

const MIN = 60_000;
const row = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id: vid(),
  kind: 'weights',
  date: '2026-12-14',
  startedAt: '2026-12-14T17:31:00.000Z',
  endedAt: '2026-12-14T18:35:00.000Z',
  pauses: [],
  title: 'Push',
  activeMs: 64 * MIN,
  sets: 19,
  totalG: 3_605_000,
  prs: 0,
  avgBpm: null,
  ...over,
});
const PREV = row({ date: '2026-11-30', activeMs: 68 * MIN, sets: 18, totalG: 3_380_000 });

const summary = (
  workout: Partial<WorkoutRow>,
  previous: Partial<WorkoutRow> | null,
  over: Partial<SummaryInput> = {},
): SummaryInput => ({
  workout: row(workout),
  previous: previous && { ...PREV, ...previous },
  ready: null,
  sets: [],
  exercises: [],
  heart: { state: 'waiting', avg: null, max: null, caloriesKcal: null, stepS: 15, series: [] },
  ...over,
});

const text = (r: Reason) => r.map((p) => p.text).join('');
/** As the prototype writes them: the strong parts in asterisks. */
const marked = (r: Reason) => r.map((p) => (p.strong ? `*${p.text}*` : p.text)).join('');
const reasons = (s: SummaryInput) => howItWent(s).reasons.map(marked);

const metric = (
  key: ReadyMetric['key'],
  today: number | null,
  normal: number,
  side: ReadyMetric['side'],
) => ({ key, today, normal, band: [0, 0], side, strip: [] }) as ReadyMetric;
const ready = (word: 'well' | 'normal' | 'below', metrics: ReadyMetric[]): ReadyDto => ({
  state: 'ready',
  word,
  metrics,
  basedOn: 20,
});
const NORMAL = ready('normal', [
  metric('sleep', 432, 430, 'normal'),
  metric('hrv', 42, 42, 'normal'),
  metric('rhr', 58, 58, 'normal'),
]);

const press = exercise({ name: 'Incline dumbbell press', perDumbbell: true });
const pr = setDto({ exerciseId: press.id, weightG: 20_000, reps: 6, prKind: 'reps' });

describe('workoutTitle', () => {
  it('names weight training by its day, everything else by its kind', () => {
    expect(workoutTitle({ kind: 'weights' }, 'Push')).toBe('Push');
    expect(workoutTitle({ kind: 'weights' }, null)).toBe('Weight training');
    expect(workoutTitle({ kind: 'running' }, 'Push')).toBe('Running');
    expect(workoutTitle({ kind: 'weights', name: 'Full body' }, 'Push')).toBe('Full body');
    expect(workoutTitle({ kind: 'walking', name: 'Treadmill' }, null)).toBe('Treadmill');
    expect(workoutTitle({ kind: 'weights', name: null }, 'Push')).toBe('Push');
    expect(WORKOUT_KINDS.every((k) => WORKOUT_TITLES[k])).toBe(true);
  });
});

describe('howItWent: new lifts, steady cardio and names', () => {
  const curl = exercise({ name: 'Dumbbell curl' });
  const first = [press, curl].map((e) =>
    setDto({ exerciseId: e.id, prKind: 'e1rm', firstLog: true, loggedAt: '2026-12-14T18:18:00Z' }),
  );
  /** 49 minutes around 110, the last set at 47, then 15 minutes around 146. */
  const heart = {
    state: 'full',
    avg: 120,
    max: 150,
    caloriesKcal: null,
    stepS: 15,
    series: [...Array<number>(196).fill(110), ...Array<number>(60).fill(146)],
  } as const;
  const cardio = '*15 minutes of steady cardio* after your sets, 146 bpm on average';

  it('a first session has new lifts, no PRs', () => {
    const s = summary({ title: 'Full body' }, null, {
      sets: first,
      exercises: [press, curl],
      heart: { ...heart, series: [...heart.series] },
      ready: NORMAL,
    });
    expect(newLifts(s)).toBe(2);
    expect(liftRows(s).map((r) => r.pr)).toEqual([false, false]);
    expect(howItWent(s).title).toBe('Your first timed Full body');
    expect(reasons(s)).toEqual([
      '*2 new lifts.* Next time, each has a number to beat',
      cardio,
      'You came in *at your normal*: 7 h 12 asleep, resting heart rate 58',
    ]);
  });

  it('a new lift alone is not stronger, and a PR is named before it', () => {
    const one = { sets: [first[1]], exercises: [curl] };
    const same = summary({}, { totalG: 3_605_000 }, one);
    expect(howItWent(same).tone).toBe('same');
    expect(reasons(same)[1]).toBe('*1 new lift.* Next time, it has a number to beat');
    const both = summary({ prs: 1 }, {}, { sets: [pr, first[1]], exercises: [press, curl] });
    expect(newLifts(both)).toBe(1);
    expect(reasons(both)[0]).toBe('*1 PR:* incline dumbbell press, 20 × 6');
  });

  it('cardio comes after the comparison', () => {
    const s = summary(
      { prs: 1 },
      {},
      {
        sets: [pr, setDto({ exerciseId: press.id, loggedAt: '2026-12-14T18:15:00Z' })],
        exercises: [press],
        heart: { ...heart, series: [...heart.series] },
      },
    );
    expect(reasons(s)[2]).toBe(cardio);
  });

  it('another kind with a name is called by it', () => {
    const walk = { kind: 'walking', title: 'Treadmill', activeMs: 32 * MIN } as const;
    expect(howItWent(summary(walk, null)).title).toBe('Your first timed Treadmill');
    const s = summary(walk, { ...walk, activeMs: 28 * MIN });
    expect(howItWent(s).title).toBe('32 minutes of Treadmill');
    expect(reasons(s)[0]).toBe('*4 minutes longer* than your last Treadmill, Mon 30 Nov');
  });
});

describe('howItWent: rule 1, no earlier one', () => {
  it('weights: first timed Push, its PRs and what comes next', () => {
    const s = summary({ prs: 1 }, null, { sets: [pr], exercises: [press] });
    expect(howItWent(s)).toMatchObject({ tone: 'first', title: 'Your first timed Push' });
    expect(reasons(s)).toEqual([
      '*1 PR:* incline dumbbell press, 20 × 6',
      'Next time, this compares the two sessions',
    ]);
  });

  it('wins for the other kinds too, with the length as its first reason', () => {
    const s = summary({ kind: 'running', title: 'Running', activeMs: 32 * MIN }, null);
    expect(howItWent(s)).toMatchObject({ tone: 'first', title: 'Your first timed run' });
    expect(reasons(s)[0]).toBe('*32 minutes* of running');
  });

  it('without a split day it is a session', () => {
    expect(howItWent(summary({ title: 'Weight training' }, null)).title).toBe(
      'Your first timed weight training session',
    );
  });

  it('claims nothing when the phone does not know the earlier ones', () => {
    const s = summary({}, null, { previousUnknown: true, ready: NORMAL });
    expect(howItWent(s)).toMatchObject({ tone: 'plain', title: '1 hour 4 minutes of Push' });
    expect(reasons(s)).toHaveLength(1);
  });
});

describe('howItWent: rules 2 to 4, weights', () => {
  it('a PR is stronger even with less weight in total', () => {
    const s = summary(
      { prs: 1, totalG: 3_000_000, sets: 16 },
      {},
      {
        sets: [pr],
        exercises: [press],
        ready: NORMAL,
      },
    );
    expect(howItWent(s)).toMatchObject({ tone: 'better', title: 'Stronger than your last Push' });
    expect(reasons(s)).toEqual([
      '*1 PR:* incline dumbbell press, 20 × 6',
      '*380 kg less* in total than Mon 30 Nov, with 2 sets fewer',
      'You came in *at your normal*: 7 h 12 asleep, resting heart rate 58',
    ]);
  });

  it.each([
    ['exactly 5 % up', 105_000, 100_000, 'better'],
    ['just under 5 % up', 104_999, 100_000, 'same'],
    ['equal', 100_000, 100_000, 'same'],
    ['just under 5 % down', 95_001, 100_000, 'same'],
    ['exactly 5 % down', 95_000, 100_000, 'lighter'],
    ['from nothing to something', 50_000, 0, 'better'],
    ['nothing both times', 0, 0, 'same'],
    ['from something to nothing', 0, 50_000, 'lighter'],
  ])('%s', (_, now, before, tone) => {
    const s = howItWent(summary({ totalG: now }, { totalG: before }));
    expect(s.tone).toBe(tone);
    expect(s.reasons.map(text).join()).not.toMatch(/NaN|Infinity/);
  });

  it('words the total against last time, in kg and lb', () => {
    const s = summary({}, {});
    expect(reasons(s)).toEqual(['*225 kg more* in total than Mon 30 Nov, in 4 minutes less']);
    expect(howItWent(s, { units: 'lb' }).reasons.map(text)[0]).toBe(
      '496 lb more in total than Mon 30 Nov, in 4 minutes less',
    );
    expect(reasons(summary({ activeMs: 69 * MIN }, {}))[0]).toMatch(/, in 1 minute more$/);
    expect(reasons(summary({ activeMs: 68 * MIN }, {}))[0]).toMatch(/than Mon 30 Nov$/);
    expect(reasons(summary({ totalG: PREV.totalG }, {}))[0]).toBe(
      '*The same total* as Mon 30 Nov, with 1 set more',
    );
    // another year says so
    expect(reasons(summary({ date: '2027-01-02' }, {}))[0]).toContain('than Mon 30 Nov 2026');
  });

  it('only bodyweight both times compares the sets', () => {
    expect(reasons(summary({ totalG: 0 }, { totalG: 0 }))[0]).toBe(
      '*1 set more* than Mon 30 Nov, in 4 minutes less',
    );
    expect(reasons(summary({ totalG: 0, sets: 18 }, { totalG: 0 }))[0]).toMatch(
      /^\*The same number of sets\* as Mon 30 Nov/,
    );
  });

  it('lighter: says when no lift went below its last weight, and only then', () => {
    const last = (weightG: number) => ({
      date: '2026-11-30',
      sets: [setDto({ exerciseId: press.id, weightG })],
    });
    const sets = [setDto({ exerciseId: press.id, weightG: 20_000 })];
    const make = (weightG: number) =>
      summary(
        { totalG: 3_070_000, sets: 16 },
        {},
        {
          sets,
          exercises: [{ ...press, lastSession: last(weightG) }],
          ready: ready('below', [
            metric('sleep', 340, 430, 'worse'),
            metric('rhr', 58, 58, 'normal'),
          ]),
        },
      );
    expect(howItWent(make(20_000)).title).toBe('Lighter than your last Push');
    expect(reasons(make(20_000))).toEqual([
      '*310 kg less* in total than Mon 30 Nov, with 2 sets fewer',
      'No lift went below its last weight',
      'You came in *below your normal*: 5 h 40 asleep, your normal is 7 h 10',
    ]);
    expect(reasons(make(22_500))).toHaveLength(2);
    expect(reasons(summary({ totalG: 0, sets: 0 }, {}))).toHaveLength(1);
  });

  it('compares nothing when no set was logged, now or last time', () => {
    const now = howItWent(summary({ sets: 0, totalG: 0 }, {}));
    expect(now).toMatchObject({ tone: 'plain', title: '1 hour 4 minutes of Push' });
    expect(now.reasons.map(text)).toEqual(['No sets logged']);
    const last = howItWent(summary({}, { sets: 0, totalG: 0 }));
    expect(last).toMatchObject({ tone: 'plain', title: '1 hour 4 minutes of Push', reasons: [] });
  });

  it('names two lifts at most, each by its best PR set, and keeps the capital of a name', () => {
    const rdl = exercise({ name: 'Romanian deadlift' });
    const tbar = exercise({ name: 'T-bar row' });
    const sets = [
      setDto({ exerciseId: rdl.id, weightG: 100_000, prKind: 'reps' }),
      setDto({ exerciseId: rdl.id, weightG: 110_000, prKind: 'both' }),
      setDto({ exerciseId: tbar.id, weightG: 50_000, prKind: 'e1rm' }),
      pr,
    ];
    const s = summary({ prs: 4 }, {}, { sets, exercises: [press, rdl, tbar] });
    expect(reasons(s)[0]).toBe(
      '*4 PRs:* Romanian deadlift, 110 × 5; T-bar row, 50 × 5 and 1 more lift',
    );
  });
});

describe('howItWent: rule 5, other kinds', () => {
  const run = (min: number, prev: number, over: Partial<SummaryInput> = {}) =>
    summary(
      { kind: 'running', title: 'Running', activeMs: min * MIN },
      { kind: 'running', title: 'Running', date: '2026-11-27', activeMs: prev * MIN },
      over,
    );
  it('the length, and the difference from last time', () => {
    const s = run(32, 28, { ready: NORMAL });
    expect(howItWent(s)).toMatchObject({ tone: 'plain', title: '32 minutes of running' });
    expect(reasons(s)).toEqual([
      '*4 minutes longer* than your last run, Fri 27 Nov',
      'You came in *at your normal*: 7 h 12 asleep, resting heart rate 58',
    ]);
    expect(reasons(run(27, 28))[0]).toBe('*1 minute shorter* than your last run, Fri 27 Nov');
    expect(reasons(run(28, 28))[0]).toBe('*The same length* as your last run, Fri 27 Nov');
  });

  it('ignores weight and PRs', () => {
    const s = run(90, 90);
    s.workout.prs = 2;
    expect(howItWent(s)).toMatchObject({ tone: 'plain', title: '1 hour 30 minutes of running' });
  });
});

describe('howItWent: Ready', () => {
  const only = (r: ReadyDto | null) => reasons(summary({}, {}, { ready: r })).slice(1);
  it('says nothing while it waits, learns, is missing or could compare nothing', () => {
    expect(only(null)).toEqual([]);
    expect(only({ state: 'waiting' })).toEqual([]);
    expect(only({ state: 'history', nights: 3, need: 14 })).toEqual([]);
    expect(only(ready('normal', [metric('sleep', 400, 400, null)]))).toEqual([]);
  });

  it('well rested, and the first number that moved it', () => {
    expect(
      only(ready('well', [metric('sleep', 430, 430, 'normal'), metric('hrv', 50, 42, 'better')])),
    ).toEqual(['You came in *well rested*: HRV 50 ms, your normal is 42']);
    expect(only(ready('below', [metric('rhr', 64, 58, 'worse')]))).toEqual([
      'You came in *below your normal*: resting heart rate 64, your normal is 58',
    ]);
  });
});

describe('liftRows', () => {
  it('one row per exercise in first-logged order, with best, last time and PR', () => {
    const bench = exercise({
      name: 'Bench press',
      lastSession: {
        date: '2026-12-07',
        sets: [
          setDto({ exerciseId: 'x', weightG: 60_000 }),
          setDto({ exerciseId: 'x', weightG: 62_500 }),
        ],
      },
    });
    const sets = [
      setDto({ exerciseId: press.id, weightG: 17_500, reps: 8 }),
      setDto({ exerciseId: bench.id, weightG: 62_500 }),
      pr,
    ];
    const rows = liftRows({ sets, exercises: [bench, press] });
    expect(rows.map((r) => [r.name, r.count, r.pr, r.best.weightG, r.last?.best.weightG])).toEqual([
      ['Incline dumbbell press', 2, true, 20_000, undefined],
      ['Bench press', 1, false, 62_500, 62_500],
    ]);
    expect(rows[0].sets).toEqual([sets[0], pr]);
    expect(rows[1].last?.date).toBe('2026-12-07');
    expect(liftRows({ sets: [], exercises: [bench] })).toEqual([]);
  });
});

describe('averageRestMs and formatTotal', () => {
  const at = (m: number) => ({ loggedAt: new Date(Date.UTC(2026, 11, 14, 18, m)).toISOString() });
  it('is the mean gap between sets without the pauses', () => {
    expect(averageRestMs([at(0), at(3), at(10)], [])).toBe(5 * MIN);
    const pauses = [
      { from: at(4).loggedAt, to: at(8).loggedAt },
      { from: at(20).loggedAt, to: at(30).loggedAt },
    ];
    expect(averageRestMs([at(0), at(3), at(10)], pauses)).toBe(3 * MIN);
    expect(averageRestMs([at(0)], [])).toBeNull();
    expect(averageRestMs([], [])).toBeNull();
  });

  it('formats totals', () => {
    expect(formatTotal(3_605_000, 'kg')).toBe('3,605');
    expect(formatTotal(453_592, 'lb')).toBe('1,000');
  });
});
