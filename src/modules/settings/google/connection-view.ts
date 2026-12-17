import { TZDate } from '@date-fns/tz';
import { format, isSameDay } from 'date-fns';
import type { GoogleConnectionDto } from '@/modules/activity/types';
import { formatDay } from '@/modules/today/format-date';

/** What 4f and the 4a row say: the connection's status in the user's words. */
export type ConnectionKind = 'connected' | 'expired' | 'none' | 'failed';

/** Expired wins; an error, or an active connection whose last sync failed, is "Sync failed". */
export function connectionKind(
  c: Pick<GoogleConnectionDto, 'status' | 'lastError'>,
): ConnectionKind {
  if (c.status === 'expired') return 'expired';
  if (c.status === 'none') return 'none';
  if (c.status === 'error' || c.lastError) return 'failed';
  return 'connected';
}

/** "18:20", read in the profile's time zone. */
export function formatClock(iso: string, timeZone: string): string {
  return format(new TZDate(new Date(iso), timeZone), 'HH:mm');
}

/** "Fri 11 Dec", read in the profile's time zone. */
export function formatWhen(iso: string, timeZone: string): string {
  return format(new TZDate(new Date(iso), timeZone), 'EEE d MMM');
}

/** "Today 18:20" or "Fri 11 Dec 22:05". */
export function formatStamp(iso: string, timeZone: string, now: Date = new Date()): string {
  const at = new TZDate(new Date(iso), timeZone);
  const clock = format(at, 'HH:mm');
  return isSameDay(at, new TZDate(now, timeZone))
    ? `Today ${clock}`
    : `${format(at, 'EEE d MMM')} ${clock}`;
}

/** "11 Oct to 13 Dec 2026" (the years only where they differ), from floating dates. */
export function formatRange(first: string, last: string): string {
  const a = formatDay(first, 'short').split(' ').slice(1).join(' ');
  const b = formatDay(last, 'short').split(' ').slice(1).join(' ');
  const [y1, y2] = [first.slice(0, 4), last.slice(0, 4)];
  return y1 === y2 ? `${a} to ${b} ${y2}` : `${a} ${y1} to ${b} ${y2}`;
}
