import type { ExerciseKind } from '@/modules/exercises/catalog';
import { E1RM_MAX_REPS, e1rmG, type PrKind } from '@/modules/lifts/pr';
import { addDays } from '@/modules/today/dates';
import type { LiftDto, LiftRange, LiftSummaryDto, Metric } from './types';

// Per-lift numbers for 2a and 2b (flows 02 "Rules", spec m2-progress-habits §1 and Q5).
// Pure and client-safe: the server builds ProgressDto and LiftDto with these.
//
// - The metric is 'reps' only for a bodyweight exercise whose every set is at 0 g (most reps
//   per day); otherwise 'e1rm' (Epley on sets of 12 reps or fewer; a bodyweight set's weight
//   is the added weight).
// - A day's value is its best set by the metric. With 'e1rm', a set over 12 reps or at 0 g
//   (a bodyweight lift's unloaded sets, once some sets carry added weight) has no estimate; a
//   day with no estimated set has no value: it is in the history and best by reps, but not on
//   the chart, the spark, the change or the best.
// - A PR day is a day with at least one set the server flagged (pr_kind).

/** The fields of a set these functions read (SetDto has them all). */
export type StatSet = {
  id: string;
  /** Floating date, YYYY-MM-DD. */
  date: string;
  weightG: number;
  reps: number;
  prKind: PrKind | null;
  /** ISO timestamp: orders sets within a day (earlier wins a tie). */
  loggedAt?: string;
};

export type DayBest = {
  date: string;
  /** Grams (e1rm) or reps; null when no set that day counts for the metric. */
  value: number | null;
  /** Any set that day has a PR flag. */
  pr: boolean;
  /** That day's best set by the metric (see bestSetOf). */
  bestSetId: string;
};

/** Days in a range, counting today: 3M is the last 91 days, 1Y the last 365. */
export const RANGE_DAYS: Record<Exclude<LiftRange, 'all'>, number> = { '3m': 91, '1y': 365 };

/** The 4-week window of "change" (Q5), in days. */
export const CHANGE_WINDOW_DAYS = 28;

/** Points in the 2a sparkline: the last 8 logged days. */
export const SPARK_DAYS = 8;

/** Most reps per day for a bodyweight lift never loaded; estimated 1RM otherwise. */
export function liftMetric(kind: ExerciseKind, sets: readonly Pick<StatSet, 'weightG'>[]): Metric {
  return kind === 'bodyweight' && sets.every((s) => s.weightG === 0) ? 'reps' : 'e1rm';
}

/** A set's value by the metric: reps, or Epley grams (null over 12 reps or at 0 g). */
export function setValue(set: Pick<StatSet, 'weightG' | 'reps'>, metric: Metric): number | null {
  if (metric === 'reps') return set.reps;
  return set.weightG > 0 ? e1rmG(set.weightG, set.reps) : null;
}

const byTime = (a: StatSet, b: StatSet) =>
  (a.loggedAt ?? '') < (b.loggedAt ?? '')
    ? -1
    : (a.loggedAt ?? '') > (b.loggedAt ?? '')
      ? 1
      : a.id < b.id
        ? -1
        : a.id > b.id
          ? 1
          : 0;

/**
 * The best of one day's sets by the metric; the earlier set wins a tie. With 'e1rm' and no set
 * with an estimate, the heaviest set (then most reps). Null for no sets.
 */
export function bestSetOf<T extends StatSet>(sets: readonly T[], metric: Metric): T | null {
  let best: T | null = null;
  let bestKey: [number, number, number] | null = null;
  for (const s of [...sets].sort(byTime)) {
    const v = setValue(s, metric);
    // counted sets first (1), then by value; uncounted sets by weight, then reps
    const key: [number, number, number] =
      v === null ? [0, s.weightG, s.reps] : [1, v, metric === 'reps' ? 0 : s.weightG];
    if (
      !bestKey ||
      key[0] > bestKey[0] ||
      (key[0] === bestKey[0] && key[1] > bestKey[1]) ||
      (key[0] === bestKey[0] && key[1] === bestKey[1] && key[2] > bestKey[2])
    ) {
      best = s;
      bestKey = key;
    }
  }
  return best;
}

/** One entry per logged date, oldest first: the day's value, PR flag and best set. */
export function dayBests(sets: readonly StatSet[], metric: Metric): DayBest[] {
  const byDate = new Map<string, StatSet[]>();
  for (const s of sets) {
    const list = byDate.get(s.date);
    if (list) list.push(s);
    else byDate.set(s.date, [s]);
  }
  return [...byDate.keys()].sort().map((date) => {
    const day = byDate.get(date)!;
    const best = bestSetOf(day, metric)!;
    return {
      date,
      value: setValue(best, metric),
      pr: day.some((s) => s.prKind != null),
      bestSetId: best.id,
    };
  });
}

/** Days that have a value, as chart points, within `range` ending `today`. */
export function chartPoints(
  days: readonly DayBest[],
  range: LiftRange,
  today: string,
): LiftDto['points'] {
  const from = range === 'all' ? null : addDays(today, -(RANGE_DAYS[range] - 1));
  return days
    .filter((d) => d.value !== null && (from === null || d.date >= from))
    .map((d) => ({ date: d.date, value: d.value!, pr: d.pr }));
}

/** The highest day value and the first date it was reached; null when no day has a value. */
export function bestOf(days: readonly DayBest[]): { value: number; date: string } | null {
  let best: { value: number; date: string } | null = null;
  for (const d of days) {
    if (d.value !== null && (best === null || d.value > best.value)) {
      best = { value: d.value, date: d.date };
    }
  }
  return best;
}

/**
 * For each rep count done (1 to 12), the heaviest weight and the first date it was lifted;
 * then '13+': the heaviest set over 12 reps (equal weight: more reps, then the earlier date),
 * with its actual rep count in `repsDone`. Rep counts never done are left out.
 */
export function bestByReps(sets: readonly StatSet[]): LiftDto['bestByReps'] {
  const best = new Map<number | '13+', { weightG: number; date: string; repsDone: number }>();
  for (const s of sets) {
    const key = s.reps > E1RM_MAX_REPS ? '13+' : s.reps;
    const prev = best.get(key);
    const better =
      !prev ||
      s.weightG > prev.weightG ||
      (s.weightG === prev.weightG &&
        (s.reps > prev.repsDone || (s.reps === prev.repsDone && s.date < prev.date)));
    if (better) best.set(key, { weightG: s.weightG, date: s.date, repsDone: s.reps });
  }
  const order = (k: number | '13+') => (k === '13+' ? Infinity : k);
  return [...best.entries()]
    .sort(([a], [b]) => order(a) - order(b))
    .map(([reps, v]) => ({ reps, weightG: v.weightG, date: v.date, repsDone: v.repsDone }));
}

/**
 * Change over 4 weeks (Q5): the best value in the last 28 days (today and the 27 before) minus
 * the best in the 28 days before those. 'new' when nothing counted in the earlier 28 days;
 * null when nothing counted in the last 28.
 */
export function changeOver4Weeks(
  days: readonly DayBest[],
  today: string,
): LiftSummaryDto['change'] {
  const recentFrom = addDays(today, -(CHANGE_WINDOW_DAYS - 1));
  const earlierFrom = addDays(recentFrom, -CHANGE_WINDOW_DAYS);
  let recent: number | null = null;
  let earlier: number | null = null;
  for (const d of days) {
    if (d.value === null || d.date > today) continue;
    if (d.date >= recentFrom) recent = Math.max(recent ?? d.value, d.value);
    else if (d.date >= earlierFrom) earlier = Math.max(earlier ?? d.value, d.value);
  }
  if (recent === null) return null;
  if (earlier === null) return 'new';
  return { delta: recent - earlier };
}

/** The last 8 days with a value, oldest first. */
export function spark(days: readonly DayBest[]): number[] {
  return days
    .filter((d) => d.value !== null)
    .slice(-SPARK_DAYS)
    .map((d) => d.value!);
}

/** The latest date with a PR set, or null. */
export function lastPrDate(sets: readonly StatSet[]): string | null {
  let last: string | null = null;
  for (const s of sets) if (s.prKind != null && (last === null || s.date > last)) last = s.date;
  return last;
}

/** Number of sets with a PR flag. */
export function prCount(sets: readonly StatSet[]): number {
  return sets.reduce((n, s) => n + (s.prKind != null ? 1 : 0), 0);
}

/**
 * One lift's row on 2a. `sets` must be non-empty. `best` is null when no set counts for the
 * metric (an e1RM lift only ever done for more than 12 reps).
 */
export function liftSummary(
  exercise: Pick<LiftSummaryDto, 'id' | 'name' | 'kind' | 'perDumbbell' | 'muscle'>,
  sets: readonly StatSet[],
  today: string,
): LiftSummaryDto {
  const metric = liftMetric(exercise.kind, sets);
  const days = dayBests(sets, metric);
  return {
    id: exercise.id,
    name: exercise.name,
    kind: exercise.kind,
    perDumbbell: exercise.perDumbbell,
    muscle: exercise.muscle,
    metric,
    best: bestOf(days)?.value ?? null,
    change: changeOver4Weeks(days, today),
    spark: spark(days),
    lastPrDate: lastPrDate(sets),
    lastLogged: days[days.length - 1]!.date,
    prCount: prCount(sets),
    stalledSince: null, // set by getProgress (needs the stall check)
  };
}
