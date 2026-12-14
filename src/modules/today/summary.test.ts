import { describe, expect, it } from 'vitest';
import { bootstrap, exercise, setDto, vid } from '@/modules/offline/fixtures.test-util';
import {
  bestSet,
  dayAfter,
  dayPosition,
  exerciseCount,
  formatWeight,
  rotationNextUp,
  rowSummary,
  setText,
  setsToday,
  shownDay,
  workoutRows,
} from './summary';
import type { SplitDayDto } from './types';

const day = (over: Partial<SplitDayDto> = {}): SplitDayDto => ({
  id: vid(),
  name: 'Push',
  isRest: false,
  position: 0,
  exerciseIds: [],
  lastTrained: null,
  ...over,
});

describe('formatWeight and setText', () => {
  it('prints kg to 0.25 and lb to 0.5 with no trailing zeros', () => {
    expect(formatWeight(60_000, 'kg')).toBe('60');
    expect(formatWeight(17_500, 'kg')).toBe('17.5');
    expect(formatWeight(18_750, 'kg')).toBe('18.75');
    expect(formatWeight(61_235, 'lb')).toBe('135');
    expect(formatWeight(1_000_000, 'kg')).toBe('1000');
  });

  it('writes weights, bodyweight and added weight', () => {
    expect(setText({ weightG: 20_000, reps: 6 }, 'weights', 'kg')).toBe('20 × 6');
    expect(setText({ weightG: 0, reps: 25 }, 'bodyweight', 'kg')).toBe('25 reps');
    expect(setText({ weightG: 10_000, reps: 8 }, 'bodyweight', 'kg')).toBe('+10 × 8');
    expect(setText({ weightG: 0, reps: 12 }, 'weights', 'kg')).toBe('0 × 12');
  });

  it('counts', () => {
    expect(setsToday(1)).toBe('1 set today');
    expect(setsToday(4)).toBe('4 sets today');
    expect(exerciseCount(1)).toBe('1 exercise');
    expect(exerciseCount(0)).toBe('0 exercises');
  });
});

describe('bestSet', () => {
  it('takes the heaviest, then the most reps, the first of equals', () => {
    const a = { weightG: 60_000, reps: 5 };
    const b = { weightG: 62_500, reps: 3 };
    const c = { weightG: 62_500, reps: 4 };
    const d = { weightG: 62_500, reps: 4 };
    expect(bestSet([a, b, c, d])).toBe(c);
    expect(bestSet([])).toBeNull();
    expect(
      bestSet([
        { weightG: 0, reps: 20 },
        { weightG: 0, reps: 25 },
      ]),
    ).toEqual({
      weightG: 0,
      reps: 25,
    });
  });
});

describe('shownDay, dayAfter, rotationNextUp', () => {
  const push = day({ name: 'Push', position: 0, lastTrained: '2026-12-07' });
  const rest = day({ name: 'Rest', isRest: true, position: 1 });
  const legs = day({ name: 'Legs', position: 2, lastTrained: '2026-12-10' });
  const splitDays = [push, rest, legs];

  it('finds the shown day and its place', () => {
    const boot = bootstrap({
      splitDays,
      nextUp: { dayId: legs.id, isRest: false, trainAnyway: null },
    });
    expect(shownDay(boot)).toEqual({ day: legs, index: 2, total: 3 });
    expect(dayPosition(2, 3)).toBe('Day 3 of 3');
    expect(dayAfter(boot)).toBe(push);
    expect(shownDay(bootstrap())).toBeNull();
    expect(dayAfter(bootstrap())).toBeNull();
  });

  it('marks next up from the bootstrap when nothing was chosen; Rest gives way to its day', () => {
    expect(
      rotationNextUp(
        bootstrap({ splitDays, nextUp: { dayId: rest.id, isRest: true, trainAnyway: legs.id } }),
      ),
    ).toBe(legs.id);
    expect(
      rotationNextUp(
        bootstrap({ splitDays, nextUp: { dayId: push.id, isRest: false, trainAnyway: null } }),
      ),
    ).toBe(push.id);
    expect(rotationNextUp(bootstrap())).toBeNull();
  });

  it('after a choice, marks the training day after the latest one trained before the date', () => {
    const boot = bootstrap({
      splitDays,
      chosenDayId: legs.id,
      nextUp: { dayId: legs.id, isRest: false, trainAnyway: null },
    });
    // Legs trained on 10 Dec is the latest: Push wraps round next (Rest is skipped).
    expect(rotationNextUp(boot)).toBe(push.id);
    // Nothing trained yet: the first training day.
    const fresh = bootstrap({
      splitDays: splitDays.map((d) => ({ ...d, lastTrained: null })),
      chosenDayId: legs.id,
      nextUp: { dayId: legs.id, isRest: false, trainAnyway: null },
    });
    expect(rotationNextUp(fresh)).toBe(push.id);
  });
});

describe('workoutRows', () => {
  it("lists the day's exercises in order, then others logged today in logged order", () => {
    const bench = exercise({ name: 'Bench press' });
    const ohp = exercise({ name: 'Overhead press' });
    const curl = exercise({ name: 'Curl' });
    const squat = exercise({ name: 'Squat' });
    const push = day({ exerciseIds: [ohp.id, bench.id, 'gone'] });
    const s1 = setDto({ exerciseId: squat.id, loggedAt: '2026-12-14T10:00:00Z' });
    const s2 = setDto({ exerciseId: curl.id, loggedAt: '2026-12-14T10:05:00Z' });
    const s3 = setDto({ exerciseId: bench.id });
    const s4 = setDto({ exerciseId: squat.id });
    const rows = workoutRows(
      bootstrap({
        splitDays: [push],
        nextUp: { dayId: push.id, isRest: false, trainAnyway: null },
        exercises: [bench, curl, ohp, squat],
        todaySets: [s1, s2, s3, s4],
      }),
    );
    expect(rows.map((r) => [r.exercise.name, r.inDay, r.sets.length])).toEqual([
      ['Overhead press', true, 0],
      ['Bench press', true, 1],
      ['Squat', false, 2],
      ['Curl', false, 1],
    ]);
  });

  it('lists only what was logged on a rest day or with no split', () => {
    const bench = exercise();
    const rest = day({ isRest: true, exerciseIds: [bench.id] });
    expect(
      workoutRows(
        bootstrap({
          splitDays: [rest],
          nextUp: { dayId: rest.id, isRest: true, trainAnyway: null },
          exercises: [bench],
        }),
      ),
    ).toEqual([]);
    const s = setDto({ exerciseId: bench.id });
    expect(workoutRows(bootstrap({ exercises: [bench], todaySets: [s] }))).toHaveLength(1);
  });
});

describe('rowSummary', () => {
  it('shows the last session\'s best set and date, "kg each" for dumbbells', () => {
    const ex = exercise({
      name: 'Incline dumbbell press',
      perDumbbell: true,
      lastSession: {
        date: '2026-11-30',
        sets: [
          setDto({ exerciseId: 'x', weightG: 15_000, reps: 10 }),
          setDto({ exerciseId: 'x', weightG: 17_500, reps: 8 }),
        ],
      },
    });
    const s = rowSummary({ exercise: ex, sets: [], inDay: true }, 'kg', '2026-12-14');
    expect(s).toEqual({
      last: 'Last 17.5 × 8 · Mon 30 Nov · kg each',
      today: null,
      firstLog: false,
    });
  });

  it("shows today's count, best and PR", () => {
    const ex = exercise({ lastSession: { date: '2026-12-07', sets: [] } });
    const a = setDto({ exerciseId: ex.id, weightG: 60_000, reps: 5 });
    const b = setDto({ exerciseId: ex.id, weightG: 62_500, reps: 5, prKind: 'both' });
    const s = rowSummary({ exercise: ex, sets: [a, b], inDay: true }, 'kg');
    expect(s.today).toEqual({ best: b, text: '62.5 × 5', count: 2, pr: true });
    expect(s.firstLog).toBe(false);
  });

  it('says "Not logged yet" and First log for a new exercise', () => {
    const ex = exercise({ kind: 'bodyweight', name: 'Push-up' });
    expect(rowSummary({ exercise: ex, sets: [], inDay: true }, 'kg')).toEqual({
      last: 'Not logged yet',
      today: null,
      firstLog: true,
    });
    const first = setDto({ exerciseId: ex.id, weightG: 0, reps: 20, firstLog: true });
    const s = rowSummary({ exercise: ex, sets: [first], inDay: true }, 'kg');
    expect(s.firstLog).toBe(false);
    expect(s.today?.text).toBe('20 reps');
    expect(s.today?.pr).toBe(false);
  });
});
