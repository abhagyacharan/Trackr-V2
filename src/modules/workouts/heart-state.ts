import type { HeartState, Pause } from './types';

// Which version of the heart section a workout gets (spec m8-workouts "Rules fixed for the
// build"). Pure and client-safe: `now` is passed in.

/** Seconds per step of the series. */
export const HEART_STEP_S = 15;
/** A workout is `full` when at least this share of its steps has a reading. */
export const FULL_SHARE = 0.6;
/** After this long without readings they are `missing`, no longer `waiting`. */
export const HEART_WAIT_MS = 48 * 3_600_000;
/** Only workouts that ended this recently are first read; a stored one that is not complete always. */
export const HEART_READ_DAYS = 3;

const STEP_MS = HEART_STEP_S * 1000;

type Times = { startedAt: string; endedAt: string; pauses: readonly Pause[] };

/**
 * The share (0..1) of a finished workout's steps that have a reading. Steps wholly inside pauses
 * are left out; 0 when nothing is left. `series[i]` is the step that starts i × 15 s after the
 * start; steps past its end have no reading.
 */
export function heartCoverage(w: Times, series: readonly (number | null)[]): number {
  const start = Date.parse(w.startedAt);
  const end = Date.parse(w.endedAt);
  const pauses = w.pauses.map((p) => [Date.parse(p.from), p.to === null ? end : Date.parse(p.to)]);
  let steps = 0;
  let read = 0;
  for (let i = 0, from = start; from < end; i++, from += STEP_MS) {
    const to = Math.min(from + STEP_MS, end);
    const paused = pauses.reduce(
      (sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)),
      0,
    );
    if (paused >= to - from) continue;
    steps += 1;
    if (series[i] != null) read += 1;
  }
  return steps === 0 ? 0 : read / steps;
}

export function heartState(input: {
  /** The heart grant; null without a Google connection. */
  heartGranted: boolean | null;
  /** Google ended the connection: what is not read yet waits for a reconnect. */
  expired: boolean;
  workout: { startedAt: string; endedAt: string | null; pauses: readonly Pause[] };
  /** What is stored for the workout; null when nothing is. Not complete: it will be read again. */
  readings: { avg: number | null; series: readonly (number | null)[]; complete: boolean } | null;
  now: Date;
}): HeartState {
  const { heartGranted, expired, workout, readings, now } = input;
  if (heartGranted === null) return 'none';
  if (!heartGranted) return 'denied';
  const { startedAt, endedAt, pauses } = workout;
  if (endedAt === null) return 'waiting';
  if (readings && (readings.avg !== null || readings.series.some((v) => v != null))) {
    const share = heartCoverage({ startedAt, endedAt, pauses }, readings.series);
    return share >= FULL_SHARE ? 'full' : 'sparse';
  }
  const age = now.getTime() - Date.parse(endedAt);
  const toRead = readings ? !readings.complete : age < HEART_READ_DAYS * 86_400_000;
  if (expired && toRead) return 'expired';
  // Stored and not complete: its times were changed, so it is read again whatever its age.
  return (readings && toRead) || age < HEART_WAIT_MS ? 'waiting' : 'missing';
}
