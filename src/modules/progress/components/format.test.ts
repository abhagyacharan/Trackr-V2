import { describe, expect, it } from 'vitest';
import type { SetDto } from '@/modules/today/types';
import type { LiftDto, LiftSummaryDto } from '../types';
import {
  bestLine,
  bestText,
  changeText,
  chartSummary,
  dayMonth,
  isOneDay,
  latestPrDate,
  metricNumber,
  metricText,
  monthName,
  monthYear,
  prDateText,
  recentLifts,
  repsCells,
  sortLifts,
  typeText,
} from './format';

const TODAY = '2026-12-13';

const summary = (over: Partial<LiftSummaryDto>): LiftSummaryDto => ({
  id: 'id',
  stalledSince: null,
  name: 'Bench press',
  kind: 'weights',
  perDumbbell: false,
  muscle: 'chest',
  metric: 'e1rm',
  best: 72_917,
  change: { delta: 5000 },
  spark: [],
  lastPrDate: '2026-12-07',
  lastLogged: '2026-12-07',
  prCount: 3,
  ...over,
});

let n = 0;
const set = (date: string, kg: number, reps: number, pr = false): SetDto => ({
  id: `s${++n}`,
  exerciseId: 'ex',
  date,
  weightG: kg * 1000,
  reps,
  prKind: pr ? 'e1rm' : null,
  firstLog: false,
  loggedAt: `${date}T10:00:00.000Z`,
});

function lift(over: Partial<LiftDto> = {}): LiftDto {
  const s1 = set('2026-11-30', 60, 5, true);
  const s2 = set('2026-12-07', 62.5, 5, true);
  return {
    insights: { stall: null, sleep: null },
    profile: { units: 'kg' },
    exercise: {
      id: 'ex',
      name: 'Bench press',
      kind: 'weights',
      perDumbbell: false,
      muscle: 'chest',
      subgroup: null,
    },
    metric: 'e1rm',
    range: '3m',
    points: [
      { date: '2026-11-30', value: 70_000, pr: true },
      { date: '2026-12-07', value: 72_917, pr: true },
    ],
    best: { value: 72_917, date: '2026-12-07' },
    bestByReps: [
      { reps: 5, weightG: 62_500, date: '2026-12-07', repsDone: 5 },
      { reps: '13+', weightG: 30_000, date: '2026-09-14', repsDone: 15 },
    ],
    history: [
      { date: '2026-12-07', sets: [s2], bestSetId: s2.id },
      { date: '2026-11-30', sets: [s1], bestSetId: s1.id },
    ],
    nextCursor: null,
    ...over,
  };
}

describe('dates and months', () => {
  it('prints day and month, with the year only when it is not this one', () => {
    expect(dayMonth('2026-12-07', TODAY)).toBe('7 Dec');
    expect(dayMonth('2025-11-30', TODAY)).toBe('30 Nov 2025');
    expect(monthName(TODAY)).toBe('December');
    expect(monthYear(TODAY)).toBe('December 2026');
  });

  it('says PR today or the PR date', () => {
    expect(prDateText(TODAY, TODAY)).toBe('PR today');
    expect(prDateText('2026-12-07', TODAY)).toBe('PR 7 Dec');
  });
});

describe('metric numbers', () => {
  it('shows weight to 0.1 in the user units, reps as they are', () => {
    expect(metricNumber(72_917, 'e1rm', 'kg')).toBe(72.9);
    expect(metricNumber(100_000, 'e1rm', 'lb')).toBe(220.5);
    expect(metricNumber(12, 'reps', 'kg')).toBe(12);
    expect(metricText(72_917, 'e1rm', 'kg')).toBe('72.9 kg');
    expect(metricText(1, 'reps', 'kg')).toBe('1 rep');
    expect(metricText(12, 'reps', 'kg')).toBe('12 reps');
  });
});

describe('2a row: best', () => {
  it('rounds e1RM to whole units, with "kg each" for a per-dumbbell lift', () => {
    expect(bestText(summary({}), 'kg')).toEqual({
      value: '73',
      unit: 'kg e1RM',
      sr: 'Best estimated 1-rep max 73 kg',
    });
    expect(bestText(summary({ perDumbbell: true, best: 24_000 }), 'kg').unit).toBe('kg each e1RM');
  });

  it('shows most reps for a reps lift', () => {
    expect(bestText(summary({ metric: 'reps', best: 12 }), 'kg')).toEqual({
      value: '12',
      unit: 'most reps',
      sr: 'Most reps 12',
    });
  });

  it('shows a dash, said in words, with no best', () => {
    const b = bestText(summary({ best: null }), 'kg');
    expect(b.value).toBe('—');
    expect(b.sr).toMatch(/No estimated 1-rep max/);
  });
});

describe('2a row: change over 4 weeks (Q5)', () => {
  it('says up, down and same in the user units, with words', () => {
    expect(changeText({ delta: 5000 }, 'e1rm', 'kg')).toEqual({
      dir: 'up',
      text: '+5 kg',
      sr: 'Up 5 kg over 4 weeks',
    });
    expect(changeText({ delta: -2500 }, 'e1rm', 'kg')).toEqual({
      dir: 'down',
      text: '−2.5 kg',
      sr: 'Down 2.5 kg over 4 weeks',
    });
    expect(changeText({ delta: 200 }, 'e1rm', 'kg')?.text).toBe('same');
    expect(changeText({ delta: 0 }, 'e1rm', 'kg')?.dir).toBe('flat');
  });

  it('rounds weight to 0.5 kg or 1 lb', () => {
    expect(changeText({ delta: 4170 }, 'e1rm', 'kg')?.text).toBe('+4 kg');
    expect(changeText({ delta: 4300 }, 'e1rm', 'kg')?.text).toBe('+4.5 kg');
    expect(changeText({ delta: 4536 }, 'e1rm', 'lb')?.text).toBe('+10 lb');
  });

  it('counts reps for a reps lift', () => {
    expect(changeText({ delta: 2 }, 'reps', 'kg')?.text).toBe('+2 reps');
    expect(changeText({ delta: -1 }, 'reps', 'kg')?.text).toBe('−1 rep');
  });

  it('says New, or nothing', () => {
    expect(changeText('new', 'e1rm', 'kg')).toMatchObject({ dir: 'new', text: 'New' });
    expect(changeText(null, 'e1rm', 'kg')).toBeNull();
  });
});

describe('2a list', () => {
  const lifts = [
    summary({ id: 'a', name: 'deadlift', lastLogged: '2026-12-10', prCount: 2 }),
    summary({ id: 'b', name: 'Bench press', lastLogged: '2026-12-07', prCount: 5 }),
    summary({ id: 'c', name: 'Arnold press', lastLogged: '2026-08-01', prCount: 2 }),
  ];

  it('sorts by recent, PRs (then name) and A–Z ignoring case', () => {
    expect(sortLifts(lifts, 'recent').map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(sortLifts(lifts, 'prs').map((l) => l.id)).toEqual(['b', 'c', 'a']);
    expect(sortLifts(lifts, 'az').map((l) => l.id)).toEqual(['c', 'b', 'a']);
    // never sorts in place
    expect(lifts.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps lifts logged on or after the 90-day cutoff', () => {
    expect(recentLifts(lifts, '2026-09-14').map((l) => l.id)).toEqual(['a', 'b']);
    expect(recentLifts(lifts, '2026-08-01').map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('2b', () => {
  it('names the type', () => {
    expect(typeText({ kind: 'weights', perDumbbell: false }, 'kg')).toBe('Weights · kg');
    expect(typeText({ kind: 'weights', perDumbbell: true }, 'lb')).toBe('Weights · lb each');
    expect(typeText({ kind: 'bodyweight', perDumbbell: false }, 'kg')).toBe('Bodyweight');
  });

  it('finds the latest PR day in the points and the history', () => {
    expect(latestPrDate(lift())).toBe('2026-12-07');
    expect(latestPrDate(lift({ points: [], history: [] }))).toBeNull();
  });

  it('says the best set and its PR date', () => {
    expect(bestLine(lift(), TODAY)).toBe('Best estimated 1RM · 62.5 × 5 · PR Mon 7 Dec');
  });

  it('says "first log" when there is one day only', () => {
    const s = set(TODAY, 57.5, 5);
    const one = lift({
      points: [{ date: TODAY, value: 67_083, pr: false }],
      best: { value: 67_083, date: TODAY },
      bestByReps: [{ reps: 5, weightG: 57_500, date: TODAY, repsDone: 5 }],
      history: [{ date: TODAY, sets: [s], bestSetId: s.id }],
    });
    expect(isOneDay(one)).toBe(true);
    expect(isOneDay(lift())).toBe(false);
    expect(isOneDay(lift({ history: [lift().history[0]], nextCursor: '2026-12-07' }))).toBe(false);
    expect(bestLine(one, TODAY)).toBe('Best estimated 1RM · 57.5 × 5 · today, first log');
  });

  it('says most reps for a reps lift', () => {
    const bw = lift({
      metric: 'reps',
      exercise: { ...lift().exercise, kind: 'bodyweight' },
      best: { value: 12, date: '2026-11-30' },
    });
    expect(bestLine(bw, TODAY)).toBe('Most reps · PR Mon 30 Nov');
    expect(repsCells(bw, TODAY)).toEqual([
      expect.objectContaining({ label: 'Most reps', value: '12', date: '30 Nov', pr: false }),
    ]);
  });

  it('lists best by reps, 13+ as weight × reps, PR on the latest PR day', () => {
    const cells = repsCells(lift(), TODAY);
    expect(cells.map((c) => [c.label, c.value, c.date, c.pr])).toEqual([
      ['5 reps', '62.5', 'PR 7 Dec', true],
      ['13+', '30 × 15', '14 Sep', false],
    ]);
    expect(cells[0].sr).toBe('5 reps: 62.5 kg on 7 Dec, latest PR');
  });

  it('puts + before added weight for a loaded bodyweight lift', () => {
    const bw = lift({
      exercise: { ...lift().exercise, kind: 'bodyweight' },
      bestByReps: [{ reps: 1, weightG: 15_000, date: '2026-10-01', repsDone: 1 }],
    });
    expect(repsCells(bw, TODAY)[0]).toMatchObject({ label: '1 rep', value: '+15' });
  });

  it('summarises the chart for screen readers', () => {
    expect(chartSummary(lift())).toBe(
      'Best estimated 1RM per day, 3 months, 2 days, from 70 kg to 72.9 kg, 2 PR days',
    );
  });
});
