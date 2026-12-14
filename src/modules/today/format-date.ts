import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';

/**
 * Today's date as the prototypes print it, read in the profile's time zone:
 * `short` "Sun 13 Dec" (phone header), `long` "Sunday 13 December" (desktop panel).
 */
export function formatTodayDate(now: Date, timeZone: string): { short: string; long: string } {
  const local = new TZDate(now, timeZone);
  return { short: format(local, 'EEE d MMM'), long: format(local, 'EEEE d MMMM') };
}

const DATE_PARTS = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A floating date (YYYY-MM-DD) as the screens print it: `short` "Mon 30 Nov" (rows, the date
 * chip), `long` "Monday 30 November". A date in another year than `today` gets its year
 * ("Mon 30 Nov 2025"). Read as a calendar day, so no time zone can move it.
 */
export function formatDay(date: string, style: 'short' | 'long' = 'short', today?: string): string {
  const m = DATE_PARTS.exec(date);
  if (!m) return date;
  const day = new TZDate(Date.UTC(+m[1], +m[2] - 1, +m[3]), 'UTC');
  const base = format(day, style === 'short' ? 'EEE d MMM' : 'EEEE d MMMM');
  return today && today.slice(0, 4) !== m[1] ? `${base} ${m[1]}` : base;
}
