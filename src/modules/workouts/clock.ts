// The clocks of a workout (spec m8-workouts "Time"): always worked out from saved times, never a
// counter. Pure: the current time is passed in.
import type { Pause, WorkoutDto } from './types';

type Times = Pick<WorkoutDto, 'startedAt' | 'endedAt' | 'pauses'>;

/** Trackr asks "Still going?" after this long. */
export const STILL_GOING_MS = 4 * 3_600_000;

/** Milliseconds of `pauses` between `from` and `to`; an open pause lasts until `to`. */
export function pausedMs(pauses: readonly Pause[], from: number, to: number): number {
  return pauses.reduce((sum, p) => {
    const a = Math.max(from, Date.parse(p.from));
    const b = Math.min(to, p.to === null ? to : Date.parse(p.to));
    return sum + Math.max(0, b - a);
  }, 0);
}

/** End (or now) minus start minus pauses; never negative. */
export function activeMs(w: Times, nowMs: number): number {
  const start = Date.parse(w.startedAt);
  const end = w.endedAt === null ? nowMs : Date.parse(w.endedAt);
  return Math.max(0, end - start - pausedMs(w.pauses, start, end));
}

/** It runs and its last pause is still open. */
export function isPaused(w: Pick<WorkoutDto, 'endedAt' | 'pauses'>): boolean {
  return w.endedAt === null && w.pauses.at(-1)?.to === null;
}

/** Since the last set (pauses included: you rested either way); null before the first set. */
export function restMs(lastSetLoggedAt: string, nowMs: number): number;
export function restMs(lastSetLoggedAt: string | null, nowMs: number): number | null;
export function restMs(lastSetLoggedAt: string | null, nowMs: number): number | null {
  return lastSetLoggedAt === null ? null : Math.max(0, nowMs - Date.parse(lastSetLoggedAt));
}

/** "0:42", "38:12", "1:04:12": whole seconds, rounded down. */
export function formatClock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`;
}

/**
 * Whether to ask "Still going?": 4 hours of running time (pauses left out) since the later of
 * the start, the last set and the last "Keep going". `keptAt` is that last answer: useWorkout()
 * gives it, kept on this device per workout in the user's offline database.
 */
export function needsStillGoing(
  w: Times,
  lastSetAt: string | null,
  nowMs: number,
  keptAt: string | null = null,
): boolean {
  if (w.endedAt !== null) return false;
  const since = Math.max(
    ...[w.startedAt, lastSetAt, keptAt].flatMap((t) => (t === null ? [] : [Date.parse(t)])),
  );
  return nowMs - since - pausedMs(w.pauses, since, nowMs) >= STILL_GOING_MS;
}
