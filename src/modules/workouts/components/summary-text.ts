// The small texts of 3d that are not in "How it went" (summary.ts). Pure.
import { clockTime } from '@/modules/activity/components/format';
import { formatDay } from '@/modules/today/format-date';
import type { SetHeart } from '../heart-sets';
import type { WorkoutDto } from '../types';

/** "Sun 13 Dec · 17:31 to 18:35". */
export function whenText(w: WorkoutDto, today: string, timeZone: string): string {
  const from = clockTime(w.startedAt, timeZone);
  const times =
    w.endedAt === null ? `from ${from}` : `${from} to ${clockTime(w.endedAt, timeZone)}`;
  return `${formatDay(w.date, 'short', today)} · ${times}`;
}

/** The length as a number and its word: "1:04" hours, "52" minutes. */
export function lengthFact(activeMs: number): { value: string; word: string } {
  const min = Math.round(activeMs / 60_000);
  if (min < 60) return { value: String(min), word: min === 1 ? 'minute' : 'minutes' };
  return { value: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`, word: 'hours' };
}

/** "3 m 15 average rest", "45 s average rest". */
export function restText(ms: number): string {
  const s = Math.round(ms / 1000);
  const time = s < 60 ? `${s} s` : `${Math.floor(s / 60)} m ${String(s % 60).padStart(2, '0')}`;
  return `${time} average rest`;
}

/** "fell 24 in a minute"; zero or less is said plainly, never as a minus. */
export function fellText(fall: number): string {
  return fall > 0 ? `fell ${fall} in a minute` : 'did not fall in the minute after';
}

/** "128 bpm, fell 24 in a minute": a set's numbers under the chart. */
export function setHeartText(h: SetHeart | null): string {
  return h ? `${h.peak} bpm, ${fellText(h.fall)}` : 'No heart rate around this set';
}
