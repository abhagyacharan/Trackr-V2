// 3a's numbers and words, pure so they are tested on their own (screen 3a, flows/03-activity.md).
import { TZDate } from '@date-fns/tz';
import { format, isSameDay } from 'date-fns';
import { formatDay } from '@/modules/today/format-date';
import type {
  ActivityDayDto,
  ActivityDayValues,
  ActivityDto,
  HealthDayValues,
  HealthGrants,
} from '../types';

export type Units = ActivityDto['units'];

/** The chart's metrics, steps first (flows/03 decided 1); sleep and heart since M6. */
export type ChartMetric =
  'steps' | 'activeMinutes' | 'caloriesKcal' | 'sleepMin' | 'restingHr' | 'hrvMs';
export type ChartRange = 7 | 30;

export const CHART_METRICS: readonly {
  key: ChartMetric;
  label: string;
  unit: string;
  /** The scope the metric needs; none for activity. */
  grant?: keyof HealthGrants;
}[] = [
  { key: 'steps', label: 'Steps', unit: 'steps' },
  { key: 'activeMinutes', label: 'Active min', unit: 'active min' },
  { key: 'caloriesKcal', label: 'Calories', unit: 'kcal' },
  { key: 'sleepMin', label: 'Sleep', unit: 'asleep', grant: 'sleep' },
  { key: 'restingHr', label: 'Resting HR', unit: 'bpm resting', grant: 'heart' },
  { key: 'hrvMs', label: 'HRV', unit: 'ms HRV', grant: 'heart' },
];

/** The chart's metric chips: activity's three, then the granted sleep and heart ones. */
export function metricsFor(grants: HealthGrants): typeof CHART_METRICS {
  return CHART_METRICS.filter((m) => !m.grant || grants[m.grant]);
}

/** No sleep or heart scope granted (an ActivityDto cached before M6 reads as this). */
export const NO_GRANTS: HealthGrants = { sleep: false, heart: false };

/** A day without sleep or heart values. */
export const NO_HEALTH: HealthDayValues = {
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  restingHr: null,
  hrvMs: null,
};

/** Whole minutes as hours and minutes: 432 → { h: 7, m: 12 }. */
export function hoursMinutes(min: number): { h: number; m: number } {
  const t = Math.max(0, Math.round(min));
  return { h: Math.floor(t / 60), m: t % 60 };
}

/** "7 h 12" (the stage key, the day card, the chart's average); "20 m" under an hour. */
export function durationShort(min: number): string {
  const { h, m } = hoursMinutes(min);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} m`;
}

/** "6 h 58 m" (the tile's 7-day average); "45 m" under an hour. */
export function durationLong(min: number): string {
  const { h, m } = hoursMinutes(min);
  return h ? `${h} h ${m} m` : `${m} m`;
}

/** What a screen reader says: "7 hours 12 minutes", "1 hour", "45 minutes". */
export function durationSpoken(min: number): string {
  const { h, m } = hoursMinutes(min);
  const hs = h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '';
  const ms = m || !h ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '';
  return [hs, ms].filter(Boolean).join(' ');
}

/** "23:18": an instant read in the profile's time zone; '' if it does not parse. */
export function clockTime(iso: string, timeZone: string): string {
  const raw = new Date(iso);
  return Number.isNaN(raw.getTime()) ? '' : format(new TZDate(raw, timeZone), 'HH:mm');
}

/** "23:18 → 06:52", or null when the night has no times. */
export function bedWake(day: Partial<HealthDayValues>, timeZone: string): string | null {
  if (!day.sleepStart || !day.sleepEnd) return null;
  const a = clockTime(day.sleepStart, timeZone);
  const b = clockTime(day.sleepEnd, timeZone);
  return a && b ? `${a} → ${b}` : null;
}

/** "today", or the weekday of the wake date ("Thursday"): the day card's "woke …". */
export function wokeDay(date: string, today: string): string {
  return date === today ? 'today' : format(new Date(`${date}T12:00:00`), 'EEEE');
}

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

/** Whether any of the 30 days has a value (activity, sleep or heart). */
export function hasAnyData(
  days: readonly (ActivityDayValues & Partial<HealthDayValues>)[],
): boolean {
  return days.some(
    (d) =>
      d.steps != null ||
      d.activeMinutes != null ||
      d.caloriesKcal != null ||
      d.distanceM != null ||
      d.sleepMin != null ||
      d.restingHr != null ||
      d.hrvMs != null,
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

/** The chart's value of one day: sleep in hours, the rest as they are. */
export function chartValue(day: ActivityDayDto, metric: ChartMetric): number | null {
  const v = day[metric];
  if (v == null) return null;
  return metric === 'sleepMin' ? v / 60 : v;
}

/** The chart's average label: "avg 7,521", "avg 6 h 58" (sleep). */
export function avgLabel(metric: ChartMetric, avg: number): string {
  return `avg ${metric === 'sleepMin' ? durationShort(avg) : formatInt(avg)}`;
}

const WHAT: Record<ChartMetric, string> = {
  steps: 'Steps per day',
  activeMinutes: 'Active minutes per day',
  caloriesKcal: 'Calories per day',
  sleepMin: 'Time asleep per night',
  restingHr: 'Resting heart rate per day',
  hrvMs: 'HRV per day',
};

/** One value as a screen reader says it: "11,204 steps", "7 hours 12 minutes asleep", "58 bpm". */
function spokenValue(metric: ChartMetric, v: number): string {
  if (metric === 'sleepMin') return `${durationSpoken(v)} asleep`;
  if (metric === 'restingHr') return `${formatInt(v)} bpm`;
  if (metric === 'hrvMs') return `${formatInt(v)} ms`;
  return `${formatInt(v)} ${CHART_METRICS.find((x) => x.key === metric)!.unit}`;
}

/** "Steps per day for 7 days, 7-day average 7,521 steps. Gym days: Monday, Thursday and Sunday." */
export function chartSummary(
  metric: ChartMetric,
  days: readonly ActivityDayDto[],
  avg: number | null,
): string {
  const avgText = avg != null ? `, 7-day average ${spokenValue(metric, avg)}` : '';
  const gym = days.filter((d) => d.gym);
  let gymText = 'No gym days.';
  if (gym.length && days.length <= 7) {
    const names = gym.map((d) => format(new Date(`${d.date}T12:00:00`), 'EEEE'));
    gymText = `Gym days: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.`;
  } else if (gym.length) {
    gymText = `${gym.length} gym ${gym.length === 1 ? 'day' : 'days'}.`;
  }
  const n = `${days.length} ${days.length === 1 ? 'day' : 'days'}`;
  return `${WHAT[metric]} for ${n}${avgText}. ${gymText}`;
}

/** What a screen reader says for one bar: "Thursday 10 December: 11,204 steps, gym day". */
export function barText(day: ActivityDayDto, metric: ChartMetric, today: string): string {
  const v = day[metric];
  const title = day.date === today ? 'Today' : formatDay(day.date, 'long', today);
  return `${title}: ${v == null ? 'no data' : spokenValue(metric, v)}${day.gym ? ', gym day' : ''}`;
}
