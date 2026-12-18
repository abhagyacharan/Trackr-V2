import { addDays } from '@/modules/today/dates';
import { countPresent, median, round } from './median';
import type { HealthPoint, ReadyDto, ReadyKey, ReadyMetric, Side } from './types';

// "Ready to train" (spec m7-insights §1, Q2, Q3). Pure: `today` is passed in.
//
// - The history window is the 30 dates before `today` (today excluded). `nights` counts the dates
//   in it with any of sleep, HRV or resting HR present. Under 14 nights: 'history' (this wins
//   over 'waiting').
// - 'waiting' when today has none of the three.
// - Each metric's normal is the median of its own present values in the window, rounded to a
//   whole number (minutes, ms, bpm); null under 14 values, and then its band and side are null.
// - Bands: sleep normal ± 45 min; HRV normal ± 10 % (band shown rounded to whole ms); resting HR
//   normal ± 3 bpm. Today strictly outside the band is a side: lower sleep or HRV is 'worse',
//   higher resting HR is 'worse'; the other way is 'better'; on or inside the band 'normal'.
//   The side is decided on the unrounded band, the shown band is rounded.
// - `today` and the strip are the values as stored (not rounded). Strip: the 14 dates ending
//   today, oldest first, null where there is no value.
// - Metrics always come in the order sleep, HRV, resting HR, all three present (null fields
//   where there is nothing).
// - Word: worse > better → 'below'; better > 0 and worse = 0 → 'well'; else 'normal'.
// - `basedOn` is `nights`. A date given twice: the later entry wins.

export const READY_WINDOW_DAYS = 30;
export const READY_MIN_NIGHTS = 14;
export const READY_STRIP_DAYS = 14;
export const SLEEP_BAND_MIN = 45;
export const HRV_BAND_PCT = 10;
export const RHR_BAND_BPM = 3;

const KEYS: ReadyKey[] = ['sleep', 'hrv', 'rhr'];

const valueOf = (p: HealthPoint | undefined, key: ReadyKey): number | null =>
  p == null ? null : key === 'sleep' ? p.sleepMin : key === 'hrv' ? p.hrvMs : p.restingHr;

const exactBand = (key: ReadyKey, normal: number): [number, number] => {
  if (key === 'sleep') return [normal - SLEEP_BAND_MIN, normal + SLEEP_BAND_MIN];
  if (key === 'hrv') {
    const d = (normal * HRV_BAND_PCT) / 100;
    return [normal - d, normal + d];
  }
  return [normal - RHR_BAND_BPM, normal + RHR_BAND_BPM];
};

const sideOf = (key: ReadyKey, today: number, [lo, hi]: [number, number]): Side => {
  if (today >= lo && today <= hi) return 'normal';
  const low = today < lo;
  // lower sleep or HRV is worse; higher resting HR is worse
  return (key === 'rhr' ? !low : low) ? 'worse' : 'better';
};

export function computeReady(days: HealthPoint[], today: string): ReadyDto {
  const byDate = new Map<string, HealthPoint>();
  for (const d of days) byDate.set(d.date, d);

  const window = Array.from({ length: READY_WINDOW_DAYS }, (_, i) =>
    byDate.get(addDays(today, -READY_WINDOW_DAYS + i)),
  );
  const nights = window.filter((p) => p != null && KEYS.some((k) => valueOf(p, k) != null)).length;
  if (nights < READY_MIN_NIGHTS) return { state: 'history', nights, need: READY_MIN_NIGHTS };

  const now = byDate.get(today);
  if (KEYS.every((k) => valueOf(now, k) == null)) return { state: 'waiting' };

  const stripDates = Array.from({ length: READY_STRIP_DAYS }, (_, i) =>
    addDays(today, -(READY_STRIP_DAYS - 1) + i),
  );

  const metrics: ReadyMetric[] = KEYS.map((key) => {
    const values = window.map((p) => valueOf(p, key));
    const m = countPresent(values) >= READY_MIN_NIGHTS ? median(values) : null;
    const normal = m === null ? null : round(m);
    const exact = normal === null ? null : exactBand(key, normal);
    const todayValue = valueOf(now, key);
    return {
      key,
      today: todayValue,
      normal,
      band: exact === null ? null : [round(exact[0]), round(exact[1])],
      side: exact === null || todayValue === null ? null : sideOf(key, todayValue, exact),
      strip: stripDates.map((date) => ({ date, value: valueOf(byDate.get(date), key) })),
    };
  });

  const worse = metrics.filter((m) => m.side === 'worse').length;
  const better = metrics.filter((m) => m.side === 'better').length;
  const word = worse > better ? 'below' : better > 0 && worse === 0 ? 'well' : 'normal';
  return { state: 'ready', word, metrics, basedOn: nights };
}
