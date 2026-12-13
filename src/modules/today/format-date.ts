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
