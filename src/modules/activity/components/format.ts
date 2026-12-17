// 3a's numbers and words, pure so they are tested on their own (screen 3a, flows/03-activity.md).
import { TZDate } from '@date-fns/tz';
import { format, isSameDay } from 'date-fns';
import { formatDay } from '@/modules/today/format-date';
import type { ActivityDayDto, ActivityDayValues, ActivityDto } from '../types';

export type Units = ActivityDto['units'];

/** The chart's metrics, steps first (flows/03 decided 1). */
export type ChartMetric = 'steps' | 'activeMinutes' | 'caloriesKcal';
export type ChartRange = 7 | 30;

export const CHART_METRICS: readonly { key: ChartMetric; label: string; unit: string }[] = [
  { key: 'steps', label: 'Steps', unit: 'steps' },
  { key: 'activeMinutes', label: 'Active min', unit: 'active min' },
  { key: 'caloriesKcal', label: 'Calories', unit: 'kcal' },
];

/** How old the last sync may be before opening 3a syncs again (flows/03 "Sync"). */
export const SYNC_STALE_MS = 60 * 60 * 1000;

const METERS_PER_MILE = 1609.344;

/** "8,412". */
export function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-GB');
}

/** km, or mi for a profile in lb (DESIGN: distance follows the units). */
export function distanceUnit(units: Units): 'km' | 'mi' {
  return units === 'lb' ? 'mi' : 'km';
}

/** Metres in km or mi, to 0.1. */
export function distanceIn(meters: number, units: Units): number {
  const v = units === 'lb' ? meters / METERS_PER_MILE : meters / 1000;
  return Math.round(v * 10) / 10;
}

/** "6.1". */
export function formatDistance(meters: number, units: Units): string {
  return distanceIn(meters, units).toLocaleString('en-GB', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** One value as text, without its unit; "–" for no data. */
export function formatValue(key: keyof ActivityDayValues, v: number | null, units: Units): string {
  if (v == null) return '–';
  return key === 'distanceM' ? formatDistance(v, units) : formatInt(v);
}

/** Whether any of the 30 days has a value. */
export function hasAnyData(days: readonly ActivityDayValues[]): boolean {
  return days.some(
    (d) =>
      d.steps != null || d.activeMinutes != null || d.caloriesKcal != null || d.distanceM != null,
  );
}

/**
 * When the last sync ran, in the profile's time zone (as 4f says it): "18:20" today, else
 * "Fri 11 Dec".
 */
export function syncedLabel(iso: string, timeZone: string, now: Date = new Date()): string {
  const raw = new Date(iso);
  if (Number.isNaN(raw.getTime())) return '';
  const at = new TZDate(raw, timeZone);
  return isSameDay(at, new TZDate(now, timeZone)) ? format(at, 'HH:mm') : format(at, 'EEE d MMM');
}

/** "Fri 11 Dec": the day of the last sync (the expired banner's "Data up to …"). */
export function syncedDay(iso: string, timeZone: string): string {
  const raw = new Date(iso);
  return Number.isNaN(raw.getTime()) ? '' : format(new TZDate(raw, timeZone), 'EEE d MMM');
}

/** The header's line: "Fitbit · synced 18:20", "Synced Fri 11 Dec" (expired), "" (none). */
export function metaLine(data: ActivityDto, now: Date = new Date()): string {
  const c = data.connection;
  if (c.status === 'none') return '';
  if (!c.lastSyncedAt) return 'Fitbit · not synced yet';
  const when = syncedLabel(c.lastSyncedAt, data.timeZone, now);
  if (c.status === 'expired' || c.status === 'error' || c.lastError) return `Synced ${when}`;
  return `Fitbit · synced ${when}`;
}

/**
 * Whether opening 3a should sync now: Activity is set up, the connection is usable (active, or
 * failed last time) and the last sync is missing or older than an hour. ?connected=1 syncs
 * whatever this says.
 */
export function shouldSyncOnOpen(data: ActivityDto, now: number = Date.now()): boolean {
  if (!data.enabled) return false;
  const c = data.connection;
  if (c.status !== 'active' && c.status !== 'error') return false;
  if (!c.lastSyncedAt) return true;
  const at = Date.parse(c.lastSyncedAt);
  return !Number.isFinite(at) || now - at > SYNC_STALE_MS;
}

/** The day card's title: "Today so far", or "Thursday 10 December". */
export function dayTitle(date: string, today: string): string {
  return date === today ? 'Today so far' : formatDay(date, 'long', today);
}

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function weekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * The x labels: 7 days, each day's letter (M T W …); 30 days, "10 Dec" every 7th day counted
 * back from today, so today always has one and they never touch.
 */
export function xLabel(date: string, i: number, n: number): string {
  if (n <= 7) return LETTERS[weekday(date)];
  return (n - 1 - i) % 7 === 0 ? formatDay(date).slice(4) : '';
}

/** The days the chart shows: the last 7 or all 30. */
export function chartDays(days: readonly ActivityDayDto[], range: ChartRange): ActivityDayDto[] {
  return days.slice(-range);
}

/** "Steps per day for 7 days, 7-day average 7,521. Gym days: Monday, Thursday and Sunday." */
export function chartSummary(
  metric: ChartMetric,
  days: readonly ActivityDayDto[],
  avg: number | null,
): string {
  const m = CHART_METRICS.find((x) => x.key === metric)!;
  const what =
    metric === 'steps' ? 'Steps' : metric === 'activeMinutes' ? 'Active minutes' : 'Calories';
  const avgText = avg != null ? `, 7-day average ${formatInt(avg)} ${m.unit}` : '';
  const gym = days.filter((d) => d.gym);
  let gymText = 'No gym days.';
  if (gym.length && days.length <= 7) {
    const names = gym.map((d) => format(new Date(`${d.date}T12:00:00`), 'EEEE'));
    gymText = `Gym days: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`;
  } else if (gym.length) {
    gymText = `${gym.length} gym ${gym.length === 1 ? 'day' : 'days'}.`;
  }
  const n = `${days.length} ${days.length === 1 ? 'day' : 'days'}`;
  return `${what} per day for ${n}${avgText}. ${gymText}`;
}

/** What a screen reader says for one bar: "Thursday 10 December: 11,204 steps, gym day". */
export function barText(day: ActivityDayDto, metric: ChartMetric, today: string): string {
  const m = CHART_METRICS.find((x) => x.key === metric)!;
  const v = day[metric];
  const title = day.date === today ? 'Today' : formatDay(day.date, 'long', today);
  return `${title}: ${v == null ? 'no data' : `${formatInt(v)} ${m.unit}`}${day.gym ? ', gym day' : ''}`;
}
