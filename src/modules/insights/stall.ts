import { bestSetOf, dayBests, type StatSet } from '@/modules/progress/lift-stats';
import type { Metric } from '@/modules/progress/types';
import { addDays } from '@/modules/today/dates';
import { countPresent, mean, round } from './median';
import type { HealthPoint, StallDto, StallKey, StallRow } from './types';

// "Why it stalled" (spec m7-insights §2, Q4, Q5). Pure: `today` is passed in.
//
// - Window: the 21 dates ending today; prev: the 21 before. Sets dated after today are ignored.
// - A training day is a date with at least one set of the lift. A PR of any kind ('e1rm',
//   'reps' or 'both') counts, whatever the metric (decision 2026-12-18): the history shows every
//   PR badge, so a lift with any badge in the window is not called stalled.
// - Stalled (non-null) when the window has at least 4 training days, no PR of any kind, and the
//   lift has at least one training day before the window (any time before, not only in prev).
// - lastPr: the latest date with a PR set of any kind; its value is that day's best by the
//   metric (dayBests), or, when that is null (say a reps PR on a day of only high-rep sets of
//   an e1RM lift), the best value by the metric up to that date. Null when there is no PR, or
//   no value by the metric up to it.
// - Rows, each "now" (window) against "before" (prev):
//   sessions: training days / 3, a week, one decimal;
//   reps: mean of each training day's top set reps (bestSetOf by the metric), one decimal; left
//     out when prev has no training day;
//   sleep (min), rhr (bpm), hrv (ms), steps: mean of present values, whole numbers; only
//     computed when both windows have at least 7 values, else left out of changed and same.
// - Changed when |now − before| ≥ threshold, decided on the unrounded means: sessions 0.5,
//   reps 2, sleep 20 min, rhr 3 bpm, hrv 10 % of before, steps 15 % of before.
//   No difference at all is never a change (so a before of 0 does not count as moved).
// - Rows in the order sleep, sessions, reps, rhr, hrv, steps.
// - fitbit: health or steps was given (non-null). basedOn: days 42, liftDays = training days
//   in both windows, nights = dates with sleep in both windows.

export const STALL_WINDOW_DAYS = 21;
export const STALL_MIN_DAYS = 4;
export const STALL_MIN_FITBIT_VALUES = 7;

const ORDER: StallKey[] = ['sleep', 'sessions', 'reps', 'rhr', 'hrv', 'steps'];

/** Is |now − before| past the row's threshold. */
function isChanged(key: StallKey, before: number, now: number): boolean {
  const d = Math.abs(now - before);
  if (d === 0) return false;
  switch (key) {
    case 'sessions':
      return d >= 0.5;
    case 'reps':
      return d >= 2;
    case 'sleep':
      return d >= 20;
    case 'rhr':
      return d >= 3;
    case 'hrv':
      return d >= 0.1 * before;
    case 'steps':
      return d >= 0.15 * before;
  }
}

export function computeStall(input: {
  today: string;
  metric: Metric;
  sets: StatSet[];
  health: HealthPoint[] | null;
  steps: { date: string; steps: number | null }[] | null;
}): StallDto | null {
  const { today, metric, health, steps } = input;
  const from = addDays(today, -(STALL_WINDOW_DAYS - 1));
  const prevFrom = addDays(from, -STALL_WINDOW_DAYS);
  const prevTo = addDays(from, -1);
  const inWindow = (d: string) => d >= from && d <= today;
  const inPrev = (d: string) => d >= prevFrom && d <= prevTo;

  const sets = input.sets.filter((s) => s.date <= today);
  const isPr = (s: StatSet) => s.prKind != null;

  const dates = [...new Set(sets.map((s) => s.date))].sort();
  const windowDays = dates.filter(inWindow);
  const prevDays = dates.filter(inPrev);
  if (windowDays.length < STALL_MIN_DAYS) return null;
  if (!dates.some((d) => d < from)) return null;
  if (sets.some((s) => inWindow(s.date) && isPr(s))) return null;

  // lastPr
  const days = dayBests(sets, metric);
  const prDates = new Set(sets.filter(isPr).map((s) => s.date));
  let lastPr: StallDto['lastPr'] = null;
  let bestSoFar: number | null = null;
  for (const d of days) {
    if (d.value !== null && (bestSoFar === null || d.value > bestSoFar)) bestSoFar = d.value;
    if (!prDates.has(d.date)) continue;
    const value = d.value ?? bestSoFar;
    lastPr = value === null ? null : { date: d.date, value };
  }

  const rows: { key: StallKey; before: number; now: number; exact: [number, number] }[] = [];

  // training
  const sessionsBefore = prevDays.length / 3;
  const sessionsNow = windowDays.length / 3;
  rows.push({
    key: 'sessions',
    before: round(sessionsBefore, 1),
    now: round(sessionsNow, 1),
    exact: [sessionsBefore, sessionsNow],
  });
  if (prevDays.length > 0) {
    const topReps = (ds: string[]) =>
      mean(
        ds.map(
          (d) =>
            bestSetOf(
              sets.filter((s) => s.date === d),
              metric,
            )!.reps,
        ),
      )!;
    const before = topReps(prevDays);
    const now = topReps(windowDays);
    rows.push({ key: 'reps', before: round(before, 1), now: round(now, 1), exact: [before, now] });
  }

  // Fitbit
  const fitbitRow = (key: StallKey, points: { date: string; value: number | null }[]): void => {
    const now = points.filter((p) => inWindow(p.date)).map((p) => p.value);
    const before = points.filter((p) => inPrev(p.date)).map((p) => p.value);
    if (
      countPresent(now) < STALL_MIN_FITBIT_VALUES ||
      countPresent(before) < STALL_MIN_FITBIT_VALUES
    ) {
      return;
    }
    const b = mean(before)!;
    const n = mean(now)!;
    rows.push({ key, before: round(b), now: round(n), exact: [b, n] });
  };
  const healthByDate = new Map<string, HealthPoint>();
  for (const h of health ?? []) healthByDate.set(h.date, h);
  const healthPoints = [...healthByDate.values()];
  if (health) {
    fitbitRow(
      'sleep',
      healthPoints.map((h) => ({ date: h.date, value: h.sleepMin })),
    );
    fitbitRow(
      'rhr',
      healthPoints.map((h) => ({ date: h.date, value: h.restingHr })),
    );
    fitbitRow(
      'hrv',
      healthPoints.map((h) => ({ date: h.date, value: h.hrvMs })),
    );
  }
  if (steps) {
    const stepsByDate = new Map<string, number | null>();
    for (const s of steps) stepsByDate.set(s.date, s.steps);
    fitbitRow(
      'steps',
      [...stepsByDate].map(([date, value]) => ({ date, value })),
    );
  }

  rows.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  const changed: StallRow[] = [];
  const same: StallKey[] = [];
  for (const r of rows) {
    if (isChanged(r.key, r.exact[0], r.exact[1])) {
      changed.push({ key: r.key, before: r.before, now: r.now });
    } else same.push(r.key);
  }

  return {
    lastPr,
    window: { from, to: today },
    prev: { from: prevFrom, to: prevTo },
    changed,
    same,
    fitbit: health !== null || steps !== null,
    basedOn: {
      days: STALL_WINDOW_DAYS * 2,
      liftDays: windowDays.length + prevDays.length,
      nights: healthPoints.filter((h) => h.sleepMin != null && (inWindow(h.date) || inPrev(h.date)))
        .length,
    },
  };
}
