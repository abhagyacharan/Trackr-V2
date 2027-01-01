import { computePrs, e1rmG, type PrInputSet, type PrKind } from '@/modules/lifts/pr';

/** Pure bits of 0a Home's story, kept apart so they can be tested. All of its numbers are made up. */

/** The bar alone, and a plate of each colour a side, in the page's order: yellow, red, blue, green. */
export const BAR_KG = 20;
export const PLATE_KG = [15, 25, 20, 10] as const;

/** What is on the bar with the first n plates on both ends: 20, 50, 100, 140, 160. */
export const loadedKg = (n: number) =>
  BAR_KG + 2 * PLATE_KG.slice(0, Math.max(0, n)).reduce<number>((a, b) => a + b, 0);

type Demo = { date: string; kg: number; reps: number };
const asSets = (sets: readonly Demo[]): PrInputSet[] =>
  sets.map((s, i) => ({
    id: String(i).padStart(4, '0'),
    date: s.date,
    loggedAt: `${s.date}T18:${String(i % 60).padStart(2, '0')}:00Z`,
    weightG: s.kg * 1000,
    reps: s.reps,
  }));
/** PR kinds for sets given oldest first, by the app's own rules. */
export const prKinds = (sets: readonly Demo[]): (PrKind | null)[] =>
  computePrs(asSets(sets)).map((r) => r.prKind);

/** Three sets of incline dumbbell press; only the third beats anything. */
export const CLIMB = [
  { kg: '15', reps: '10', say: 'First working set.' },
  { kg: '17.5', reps: '8', say: 'Level with your best.' },
  { kg: '20', reps: '6', say: 'You have never lifted that.' },
] as const;
/** What came before them. */
export const CLIMB_BEFORE: readonly Demo[] = [
  { date: '2026-11-23', kg: 15, reps: 10 },
  { date: '2026-11-30', kg: 17.5, reps: 8 },
];

/** Bench press, one best set a week. */
export const BENCH: readonly Demo[] = [
  { date: '2026-09-07', kg: 50, reps: 5 },
  { date: '2026-09-14', kg: 50, reps: 6 },
  { date: '2026-09-21', kg: 50, reps: 5 },
  { date: '2026-09-28', kg: 52.5, reps: 5 },
  { date: '2026-10-05', kg: 52.5, reps: 6 },
  { date: '2026-10-12', kg: 50, reps: 7 },
  { date: '2026-10-19', kg: 55, reps: 5 },
  { date: '2026-10-26', kg: 52.5, reps: 5 },
  { date: '2026-11-02', kg: 57.5, reps: 5 },
  { date: '2026-11-09', kg: 57.5, reps: 5 },
  { date: '2026-11-16', kg: 60, reps: 5 },
  { date: '2026-11-23', kg: 57.5, reps: 6 },
  { date: '2026-11-30', kg: 60, reps: 6 },
  { date: '2026-12-07', kg: 62.5, reps: 5 },
];

/** The last lines of the export's sets.csv for that bench press, with the app's own PR kinds. */
export function setsCsv(today: Demo, lines = 3): string {
  const all = [...BENCH, today];
  const kinds = prKinds(all);
  return [
    'date,reps,pr_kind,weight_kg',
    ...all.map((s, i) => [s.date, s.reps, kinds[i] ?? '', s.kg].join(',')).slice(-lines),
  ].join('\n');
}

export type DemoLift = { name: string; each?: boolean; past: readonly Demo[] };
const two = (name: string, a: [number, number], b: [number, number], each = false): DemoLift => ({
  name,
  each,
  past: [
    { date: '2026-11-30', kg: a[0], reps: a[1] },
    { date: '2026-12-07', kg: b[0], reps: b[1] },
  ],
});
/** The split to log from: four lifts a day, each with what came before. */
export const SPLIT_DAYS = {
  Push: [
    { name: 'Bench press', past: BENCH },
    two('Incline dumbbell press', [15, 10], [17.5, 8], true),
    two('Overhead press', [35, 7], [37.5, 6]),
    two('Triceps pushdown', [25, 12], [27.5, 10]),
  ],
  Pull: [
    two('Barbell row', [60, 8], [62.5, 8]),
    two('Lat pulldown', [55, 10], [57.5, 9]),
    two('Seated cable row', [50, 10], [52.5, 10]),
    two('Barbell curl', [25, 10], [27.5, 8]),
  ],
  Legs: [
    two('Back squat', [85, 5], [87.5, 5]),
    two('Romanian deadlift', [75, 8], [80, 8]),
    two('Leg press', [140, 10], [145, 10]),
    two('Standing calf raise', [50, 12], [55, 12]),
  ],
} as const satisfies Record<string, readonly DemoLift[]>;
export type DemoDay = keyof typeof SPLIT_DAYS;

/**
 * Which of today's sets holds the record, or -1. The app's rules flag every set that beat the ones
 * before it; here only the newest keeps the red, so a beaten record hands it on.
 */
export function prToday(
  past: readonly Demo[],
  today: readonly { kg: number; reps: number }[],
): number {
  const all = [...past, ...today.map((s) => ({ kg: s.kg, reps: s.reps, date: '2026-12-13' }))];
  return prKinds(all)
    .slice(past.length)
    .findLastIndex((k) => k != null);
}

export type ChartPoint = Demo & { x: number; y: number; pr: boolean };
/** The bench chart in a w × h box: estimated 1-rep max over time, PRs marked. */
export function benchChart(w: number, h: number, pad = { x: 40, top: 70, foot: 30 }) {
  const est = BENCH.map((s) => e1rmG(s.kg * 1000, s.reps)!);
  const lo = Math.min(...est),
    hi = Math.max(...est);
  const prs = prKinds(BENCH);
  const points: ChartPoint[] = BENCH.map((s, i) => ({
    ...s,
    x: pad.x + (i / (BENCH.length - 1)) * (w - pad.x * 2),
    y: h - pad.foot - ((est[i]! - lo) / (hi - lo)) * (h - pad.foot - pad.top),
    pr: prs[i] != null,
  }));
  const path = points
    .map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  return { points, path };
}

/** A made-up night, 23:18 → 06:52 (454 minutes): stage and the minute it starts. */
const LEVEL = { W: 30, R: 85, L: 140, D: 200 } as const;
type Stage = keyof typeof LEVEL;
export const NIGHT_MIN = 454;
const NIGHT_START = 23 * 60 + 18;
const NIGHT: readonly [Stage, number][] = [
  ['W', 0],
  ['L', 12],
  ['D', 34],
  ['L', 78],
  ['R', 96],
  ['L', 118],
  ['D', 140],
  ['L', 176],
  ['R', 204],
  ['W', 226],
  ['L', 230],
  ['D', 252],
  ['L', 280],
  ['R', 310],
  ['L', 340],
  ['R', 380],
  ['L', 410],
  ['W', 446],
  ['W', NIGHT_MIN],
];
const STAGE_NAME: Record<Stage, string> = {
  W: 'Awake',
  R: 'REM',
  L: 'Light sleep',
  D: 'Deep sleep',
};

/** The stage and the time on the clock, `minute` minutes into the night. */
export function nightAt(minute: number): { stage: string; clock: string; level: number } {
  const m = Math.max(0, Math.min(NIGHT_MIN, Math.round(minute)));
  const stage = NIGHT.filter(([, from]) => from <= m).at(-1)![0];
  const t = (NIGHT_START + m) % (24 * 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return {
    stage: STAGE_NAME[stage],
    clock: `${two(Math.floor(t / 60))}:${two(t % 60)}`,
    level: LEVEL[stage],
  };
}

/**
 * The hypnogram: grid rows, stage labels and the step path, from x0 to x1 with heights scaled by k.
 * The default fills a 1440 × 260 box; phones draw a narrower one.
 */
export function hypnogram({ x0 = 60, x1 = 1380, k: scale = 1 } = {}) {
  const X = (m: number) => x0 + (m / NIGHT_MIN) * (x1 - x0);
  const Y = (s: Stage) => Math.round(LEVEL[s] * scale);
  let d = `M${X(0)} ${Y('W')}`;
  NIGHT.forEach(([s, m], k) => {
    if (k) d += ` H${X(m).toFixed(1)}`;
    d += ` V${Y(s)}`;
  });
  return {
    rows: (['W', 'R', 'L', 'D'] as const).map(Y),
    labels: [
      ['Awake', Y('W')],
      ['REM', Y('R')],
      ['Light', Y('L')],
      ['Deep', Y('D')],
    ] as const,
    path: d,
  };
}

/** A mailto that asks the maker to add a Google account to the Fitbit test list. */
export function accessMailto(address: string): string {
  const subject = encodeURIComponent('Trackr Fitbit access');
  const body = encodeURIComponent('Please add this Google account to the Fitbit test list: ');
  return `mailto:${address}?subject=${subject}&body=${body}`;
}
