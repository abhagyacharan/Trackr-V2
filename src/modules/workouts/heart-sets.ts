// Heart rate against the sets (spec m8-workouts "Fell in a minute"). Pure. `series[i]` is the
// reading of the step that starts i × 15 s after the workout's start; null (or past the end):
// no reading.
import type { SetDto } from '@/modules/today/types';
import { HEART_STEP_S } from './heart-state';
import type { WorkoutSummary } from './types';

const STEP_MS = HEART_STEP_S * 1000;
/** The peak is looked for from this long before the set was logged to this long after. */
const BEFORE_MS = 30_000;
const AFTER_MS = 15_000;
/** 60 s in steps. */
const MINUTE_STEPS = 60 / HEART_STEP_S;

export type SetHeart = {
  /** The highest value around the set, bpm. */
  peak: number;
  /** Peak minus the value a minute after it; zero or negative when it did not fall. */
  fall: number;
};

type Series = readonly (number | null)[];
type Logged = Pick<SetDto, 'loggedAt'>;

/**
 * A set's peak and how far the heart rate fell in the minute after it. The peak is the highest
 * step touching logged_at − 30 s to + 15 s (the later one when equal: the fall starts there).
 * The value a minute later is that step's, else the one a step (15 s) before or after it. Null
 * when there is no reading for either.
 */
export function setHeart(series: Series, startedAt: string, loggedAt: string): SetHeart | null {
  const at = Date.parse(loggedAt) - Date.parse(startedAt);
  const from = Math.max(0, Math.floor((at - BEFORE_MS) / STEP_MS));
  const to = Math.floor((at + AFTER_MS) / STEP_MS);
  let peak: number | null = null;
  let peakAt = -1;
  for (let i = from; i <= to; i++) {
    const v = series[i];
    if (v != null && (peak === null || v >= peak)) [peak, peakAt] = [v, i];
  }
  if (peak === null) return null;
  const later = peakAt + MINUTE_STEPS;
  const after = series[later] ?? series[later - 1] ?? series[later + 1];
  return after == null ? null : { peak, fall: peak - after };
}

/** Peak (the highest) and fall (the mean) over several sets; null when none has both. */
export function setsHeart(
  series: Series,
  startedAt: string,
  sets: readonly Logged[],
): SetHeart | null {
  const read = sets.flatMap((s) => setHeart(series, startedAt, s.loggedAt) ?? []);
  if (read.length === 0) return null;
  return {
    peak: Math.max(...read.map((r) => r.peak)),
    // + 0: never -0
    fall: Math.round(read.reduce((sum, r) => sum + r.fall, 0) / read.length) + 0,
  };
}

/** The mean fall over every set that has one, whole bpm ("fell a minute after a set"). */
export function averageFall(
  series: Series,
  startedAt: string,
  sets: readonly Logged[],
): number | null {
  return setsHeart(series, startedAt, sets)?.fall ?? null;
}

/** Per exercise id, for the Lifts list ("Up to 138 bpm, fell 24 in a minute"). */
export function exerciseHeart(
  summary: Pick<WorkoutSummary, 'workout' | 'sets' | 'heart'>,
): Map<string, SetHeart> {
  const out = new Map<string, SetHeart>();
  for (const id of new Set(summary.sets.map((s) => s.exerciseId))) {
    const sets = summary.sets.filter((s) => s.exerciseId === id);
    const heart = setsHeart(summary.heart.series, summary.workout.startedAt, sets);
    if (heart) out.set(id, heart);
  }
  return out;
}
