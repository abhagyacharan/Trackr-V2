// What 2a and 2b print, worked out from ProgressDto and LiftDto (screens 2a, 2b; spec m2 §4
// and Q5). Pure and client-safe: the views render these and format.test.ts checks them.
import { e1rmG } from '@/modules/lifts/pr';
import { G_PER_LB, type Units } from '@/modules/lifts/units';
import { formatDay } from '@/modules/today/format-date';
import { setText } from '@/modules/today/summary';
import type { LiftDto, LiftSummaryDto, Metric } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const nf = (digits: number) =>
  new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits, useGrouping: false });
const N0 = nf(0);
const N1 = nf(1);

/** Grams in `units` as a plain number (not rounded). */
export function gIn(g: number, units: Units): number {
  return units === 'kg' ? g / 1000 : g / G_PER_LB;
}

/** A metric value (grams or reps) as the number charts and bests show: 1 decimal for weight. */
export function metricNumber(value: number, metric: Metric, units: Units): number {
  if (metric === 'reps') return value;
  return Math.round(gIn(value, units) * 10) / 10;
}

/** "72.9 kg", "12 reps", "1 rep". */
export function metricText(value: number, metric: Metric, units: Units): string {
  if (metric === 'reps') return `${value} ${value === 1 ? 'rep' : 'reps'}`;
  return `${N1.format(metricNumber(value, metric, units))} ${units}`;
}

/** "7 Dec" (another year: "7 Dec 2025"). */
export function dayMonth(date: string, today?: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const base = `${d} ${MONTHS[m - 1]}`;
  return today && today.slice(0, 4) !== String(y) ? `${base} ${y}` : base;
}

/** "December" for 2026-12-13. */
export function monthName(date: string): string {
  return MONTHS_LONG[Number(date.slice(5, 7)) - 1];
}

/** "December 2026" for 2026-12-13. */
export function monthYear(date: string): string {
  return `${monthName(date)} ${date.slice(0, 4)}`;
}

/** The last PR date on a 2a row: "PR today", "PR 7 Dec". */
export function prDateText(date: string, today: string): string {
  return date === today ? 'PR today' : `PR ${dayMonth(date, today)}`;
}

// ---- 2a lift rows -----------------------------------------------------------------------------

export type BestText = {
  /** The big number ("73", "12"), or "—" with no value. */
  value: string;
  /** Under the number: "kg e1RM", "kg each e1RM", "most reps". */
  unit: string;
  /** The words a screen reader says for both. */
  sr: string;
};

/** A 2a row's number: best e1RM rounded to whole units, or most reps. */
export function bestText(
  lift: Pick<LiftSummaryDto, 'best' | 'metric' | 'perDumbbell'>,
  units: Units,
): BestText {
  if (lift.metric === 'reps') {
    if (lift.best === null) return { value: '—', unit: 'most reps', sr: 'No reps yet' };
    return {
      value: String(lift.best),
      unit: 'most reps',
      sr: `Most reps ${lift.best}`,
    };
  }
  const unit = `${units}${lift.perDumbbell ? ' each' : ''}`;
  if (lift.best === null) {
    return {
      value: '—',
      unit: `${unit} e1RM`,
      sr: 'No estimated 1-rep max yet: every set was over 12 reps',
    };
  }
  const n = N0.format(Math.round(gIn(lift.best, units)));
  return { value: n, unit: `${unit} e1RM`, sr: `Best estimated 1-rep max ${n} ${unit}` };
}

export type ChangeText =
  | { dir: 'up' | 'down' | 'flat'; text: string; sr: string }
  | { dir: 'new'; text: 'New'; sr: string }
  | null;

/** The smallest change worth saying: 0.5 kg, 1 lb, 1 rep. */
function changeStep(metric: Metric, units: Units): number {
  if (metric === 'reps') return 1;
  return units === 'kg' ? 0.5 : 1;
}

/**
 * Change over 4 weeks (Q5) in the user's units: "+5 kg", "same", "−2.5 kg", "+2 reps"; "New"
 * when nothing was logged in the 4 weeks before; null (nothing shown) when nothing in the last 4.
 */
export function changeText(
  change: LiftSummaryDto['change'],
  metric: Metric,
  units: Units,
): ChangeText {
  if (change === null) return null;
  if (change === 'new') return { dir: 'new', text: 'New', sr: 'New in the last 4 weeks' };
  const step = changeStep(metric, units);
  const raw = metric === 'reps' ? change.delta : gIn(change.delta, units);
  const n = Math.round(raw / step) * step;
  if (n === 0) return { dir: 'flat', text: 'same', sr: 'The same as 4 weeks before' };
  const abs = Math.abs(n);
  const unit = metric === 'reps' ? (abs === 1 ? 'rep' : 'reps') : units;
  const amount = `${N1.format(abs)} ${unit}`;
  return n > 0
    ? { dir: 'up', text: `+${amount}`, sr: `Up ${amount} over 4 weeks` }
    : { dir: 'down', text: `−${amount}`, sr: `Down ${amount} over 4 weeks` };
}

export type LiftSort = 'recent' | 'prs' | 'az';

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' });

/** Recent: newest lastLogged first (the server's order); PRs: most PR sets first; A–Z. */
export function sortLifts<T extends Pick<LiftSummaryDto, 'name' | 'lastLogged' | 'prCount'>>(
  lifts: readonly T[],
  sort: LiftSort,
): T[] {
  const list = [...lifts];
  if (sort === 'az') return list.sort(byName);
  if (sort === 'prs') return list.sort((a, b) => b.prCount - a.prCount || byName(a, b));
  return list.sort((a, b) =>
    a.lastLogged === b.lastLogged ? byName(a, b) : a.lastLogged < b.lastLogged ? 1 : -1,
  );
}

/** The lifts 2a lists before "Show all": logged on or after the cutoff (the last 90 days). */
export function recentLifts<T extends Pick<LiftSummaryDto, 'lastLogged'>>(
  lifts: readonly T[],
  cutoff: string,
): T[] {
  return lifts.filter((l) => l.lastLogged >= cutoff);
}

// ---- 2b ---------------------------------------------------------------------------------------

/** "Weights · kg", "Weights · kg each", "Bodyweight". */
export function typeText(ex: Pick<LiftDto['exercise'], 'kind' | 'perDumbbell'>, units: Units) {
  if (ex.kind === 'bodyweight') return 'Bodyweight';
  return `Weights · ${units}${ex.perDumbbell ? ' each' : ''}`;
}

/** The latest day with a PR set among what 2b has (chart points and loaded history). */
export function latestPrDate(lift: Pick<LiftDto, 'points' | 'history'>): string | null {
  let last: string | null = null;
  for (const p of lift.points) if (p.pr && (last === null || p.date > last)) last = p.date;
  for (const h of lift.history) {
    if (h.sets.some((s) => s.prKind !== null) && (last === null || h.date > last)) last = h.date;
  }
  return last;
}

/** Only one logged day (no chart): one history day and nothing older. */
export function isOneDay(lift: Pick<LiftDto, 'history' | 'nextCursor'>): boolean {
  return lift.history.length <= 1 && lift.nextCursor === null;
}

/**
 * The line under 2b's best number: "Best estimated 1RM · 62.5 × 5 · PR Mon 7 Dec",
 * "Most reps · PR Mon 30 Nov", first day only: "… · today, first log".
 */
export function bestLine(lift: LiftDto, today: string): string {
  if (!lift.best) {
    return lift.metric === 'reps'
      ? 'Most reps'
      : 'Best estimated 1RM · none yet: sets over 12 reps do not count';
  }
  const { date, value } = lift.best;
  const when = date === today ? 'today' : formatDay(date, 'short', today);
  const tail = isOneDay(lift) ? `${when}, first log` : `PR ${when}`;
  if (lift.metric === 'reps') return `Most reps · ${tail}`;
  // the set behind the best: the best-by-reps row of that day whose e1RM is the best
  const row = lift.bestByReps.find(
    (r) => r.date === date && e1rmG(r.weightG, r.repsDone) === value,
  );
  const set = row
    ? ` · ${setText({ weightG: row.weightG, reps: row.repsDone }, lift.exercise.kind, lift.profile.units)}`
    : '';
  return `Best estimated 1RM${set} · ${tail}`;
}

export type RepsCell = {
  key: string;
  /** "5 reps", "1 rep", "13+", "Most reps". */
  label: string;
  /** "62.5", "30 × 15", "+5", "12". */
  value: string;
  /** "7 Dec" or "PR 7 Dec". */
  date: string;
  pr: boolean;
  /** For screen readers: "5 reps: 62.5 kg on 7 Dec, latest PR". */
  sr: string;
};

/**
 * Best by reps (2b): one cell per rep count done, then 13+ as "weight × reps". A lift charted
 * by reps (bodyweight, never loaded) has one cell: most reps. The cell(s) set on the latest PR
 * day say PR in red.
 */
export function repsCells(lift: LiftDto, today: string): RepsCell[] {
  const units = lift.profile.units;
  const prDay = latestPrDate(lift);
  if (lift.metric === 'reps') {
    if (!lift.best) return [];
    const pr = lift.best.date === prDay;
    const d = dayMonth(lift.best.date, today);
    return [
      {
        key: 'most',
        label: 'Most reps',
        value: String(lift.best.value),
        date: pr ? `PR ${d}` : d,
        pr,
        sr: `Most reps: ${lift.best.value} on ${d}${pr ? ', latest PR' : ''}`,
      },
    ];
  }
  const bw = lift.exercise.kind === 'bodyweight';
  return lift.bestByReps.map((r) => {
    const w = N1.format(Math.round(gIn(r.weightG, units) * 4) / 4);
    const weight = bw ? `+${w}` : w;
    const label = r.reps === '13+' ? '13+' : `${r.reps} ${r.reps === 1 ? 'rep' : 'reps'}`;
    const value = r.reps === '13+' ? `${weight} × ${r.repsDone}` : weight;
    const pr = r.date === prDay;
    const d = dayMonth(r.date, today);
    const srValue = r.reps === '13+' ? `${weight} ${units} × ${r.repsDone}` : `${weight} ${units}`;
    return {
      key: String(r.reps),
      label,
      value,
      date: pr ? `PR ${d}` : d,
      pr,
      sr: `${label}: ${srValue} on ${d}${pr ? ', latest PR' : ''}`,
    };
  });
}

/** "1 set", "4 sets". */
export function setsCount(n: number): string {
  return `${n} ${n === 1 ? 'set' : 'sets'}`;
}

/** "1 day", "20 days". */
export function daysCount(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`;
}

/** The chart's summary for screen readers: "Best estimated 1RM per day, 3 months, from 57.5 to 72.9 kg". */
export function chartSummary(
  lift: Pick<LiftDto, 'points' | 'metric' | 'range' | 'profile'>,
): string {
  const what = lift.metric === 'reps' ? 'Most reps per day' : 'Best estimated 1RM per day';
  const range = { '3m': '3 months', '1y': '1 year', all: 'all time' }[lift.range];
  const pts = lift.points;
  if (pts.length === 0) return `${what}, ${range}: no days`;
  const first = metricText(pts[0].value, lift.metric, lift.profile.units);
  const last = metricText(pts[pts.length - 1].value, lift.metric, lift.profile.units);
  const prs = pts.filter((p) => p.pr).length;
  return `${what}, ${range}, ${pts.length} days, from ${first} to ${last}${
    prs ? `, ${prs} PR ${prs === 1 ? 'day' : 'days'}` : ''
  }`;
}
