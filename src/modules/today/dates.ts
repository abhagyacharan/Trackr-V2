import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';

// Floating dates (YYYY-MM-DD) as the user picks them, read in the profile's time zone
// (architecture.md "Dates"). Arithmetic is done on UTC midnights, so no time zone or DST
// can shift a day.

export const MIN_DATE = '2000-01-01';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written YYYY-MM-DD. */
export function isIsoDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

const toUtc = (s: string) => Date.parse(`${s}T00:00:00Z`);

/** `date` moved by `days` (may be negative). */
export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Today's date in `timeZone`. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return format(new TZDate(now, timeZone), 'yyyy-MM-dd');
}

/**
 * The dates the server accepts from a client: 2000-01-01 to today + 1 day in the profile's
 * time zone (one day of slack for a device ahead of the profile's zone).
 */
export function isAcceptedDate(date: string, timeZone: string, now: Date = new Date()): boolean {
  return isIsoDate(date) && date >= MIN_DATE && date <= addDays(todayIn(timeZone, now), 1);
}
