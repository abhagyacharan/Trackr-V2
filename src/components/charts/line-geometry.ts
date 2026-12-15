// The line chart's arithmetic (line-chart.tsx), pure so it is tested on its own.
// Rules from DESIGN.md and _charts.js: one series, 3 y labels at most, one recessive baseline,
// points evenly spaced in date order, month (or year) labels on the x axis.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Padding inside the viewBox: room for the y labels on the left and the x labels below. */
export const PAD = { left: 38, right: 10, top: 14, bottom: 26 } as const;

/** The chart's height for a width: 280 from 500 px up (desktop), 210 below (_charts.js). */
export function chartHeight(width: number): number {
  return width > 500 ? 280 : 210;
}

/** The smallest of 1, 2, 2.5, 5 × 10^k that is at least `x`. */
export function niceStep(x: number): number {
  if (!(x > 0)) return 1;
  const k = Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const s = m * 10 ** k;
    if (s >= x - 1e-9) return s;
  }
  return 10 ** (k + 1);
}

/**
 * The y range and its three labels (low, middle, high) for these values: a little room above
 * and below, the ends and the middle on a nice step (about a fifth of the range), as the
 * prototype's 55, 65, 75. Never below 0 for values ≥ 0. `integer`: whole-number labels (reps).
 */
export function yScale(
  values: readonly number[],
  integer = false,
): { lo: number; hi: number; ticks: number[] } {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const lo0 = min >= 0 ? Math.max(0, min - span * 0.15) : min - span * 0.15;
  const hi0 = max + span * 0.15;
  let step = niceStep((hi0 - lo0) / 5);
  if (integer) step = Math.max(1, Math.round(step));
  const lo = Math.floor(lo0 / step + 1e-9) * step;
  let hi = Math.ceil(hi0 / step - 1e-9) * step;
  if (hi <= lo) hi = lo + step;
  // an even number of steps, so the middle label sits on a step too (no "68.8")
  if (Math.round((hi - lo) / step) % 2 === 1) hi += step;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { lo: round(lo), hi: round(hi), ticks: [round(lo), round((lo + hi) / 2), round(hi)] };
}

/** x of the i-th of n points between x0 and x1 (one point: the middle). */
export function xAt(i: number, n: number, x0: number, x1: number): number {
  return n <= 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1);
}

export type XLabel = { i: number; text: string; anchor: 'start' | 'middle' | 'end' };

const ym = (d: string) => d.slice(0, 7);
const dayMonth = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** Whole months from the first date's month to the last's. */
function monthSpan(first: string, last: string): number {
  return (
    (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
    Number(last.slice(5, 7)) -
    Number(first.slice(5, 7))
  );
}

/**
 * The x labels for points on these dates (oldest first): the month at the first point of each
 * month ("Sep", "Oct"); over 13 months the year at the first point of each year; under 62 days
 * the first and last day ("16 Oct", "7 Dec"). Labels closer than `minGap` to the one before are
 * dropped. `x(i)` is the point's x.
 */
export function xLabels(dates: readonly string[], x: (i: number) => number, minGap = 36): XLabel[] {
  const n = dates.length;
  if (n === 0) return [];
  const anchor = (i: number): XLabel['anchor'] =>
    n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
  if (n === 1) return [{ i: 0, text: dayMonth(dates[0]), anchor: 'middle' }];

  const span = monthSpan(dates[0], dates[n - 1]);
  const days = (Date.parse(dates[n - 1]) - Date.parse(dates[0])) / 86_400_000;
  let raw: XLabel[];
  if (days < 62) {
    raw = [
      { i: 0, text: dayMonth(dates[0]), anchor: 'start' },
      { i: n - 1, text: dayMonth(dates[n - 1]), anchor: 'end' },
    ];
  } else {
    const key = span > 13 ? (d: string) => d.slice(0, 4) : ym;
    const text =
      span > 13 ? (d: string) => d.slice(0, 4) : (d: string) => MONTHS[Number(d.slice(5, 7)) - 1];
    raw = [];
    dates.forEach((d, i) => {
      if (i === 0 || key(d) !== key(dates[i - 1]))
        raw.push({ i, text: text(d), anchor: anchor(i) });
    });
  }
  const kept: XLabel[] = [];
  for (const l of raw) {
    const prev = kept[kept.length - 1];
    if (!prev || x(l.i) - x(prev.i) >= minGap) kept.push(l);
  }
  return kept;
}

/** The index of the point nearest to x (points evenly spaced from x0 to x1). */
export function nearestIndex(xv: number, n: number, x0: number, x1: number): number {
  if (n <= 1) return 0;
  const i = Math.round(((xv - x0) / (x1 - x0)) * (n - 1));
  return Math.min(n - 1, Math.max(0, i));
}
