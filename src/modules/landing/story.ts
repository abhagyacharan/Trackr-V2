/** Pure bits of 0a Home's story, kept apart so they can be tested. */

/** The hero's plates in order: red, blue, yellow, green (the logo's four). */
export const PLATE_VARS = ['--pr-fill', '--act-fill', '--accent', '--good'] as const;

/** How many of the four plates are on at hero progress p (0..1), as the bar loads them. */
export function platesOn(p: number): number {
  const per = 0.7 / 3;
  return [0, 1, 2, 3].filter((i) => p > 0.04 + i * per + per * 0.45).length;
}

/** The tally under the hero for n plates on. */
export function tallyCopy(n: number): { week: string; why: string } {
  if (n <= 0)
    return {
      week: 'Empty bar',
      why: 'Scroll to train. One plate goes on for every week you hit your training target.',
    };
  if (n >= 4)
    return { week: '4-week streak', why: 'Four weeks, four plates. Rest days never take one off.' };
  if (n === 2)
    return {
      week: 'Week 2',
      why: 'A light week you planned still counts. Hit the target, keep the plate.',
    };
  return { week: `Week ${n}`, why: 'One plate for every week you hit your target.' };
}

/** The PR clock's three steps; the last one is the PR. */
export const CLOCK_STEPS: readonly [string, string][] = [
  ['15', '10'],
  ['17.5', '8'],
  ['20', '6'],
];

/** A made-up night, 23:18 → 06:52 (454 minutes): stage and the minute it starts. */
const LEVEL = { W: 30, R: 85, L: 140, D: 200 } as const;
const NIGHT: readonly [keyof typeof LEVEL, number][] = [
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
  ['W', 454],
];

/**
 * The hypnogram: grid rows, stage labels and the step path, from x0 to x1 with heights scaled by k.
 * The default fills a 1440 × 260 box; phones draw a narrower one.
 */
export function hypnogram({ x0 = 60, x1 = 1380, k: scale = 1 } = {}) {
  const X = (m: number) => x0 + (m / 454) * (x1 - x0);
  const Y = (s: keyof typeof LEVEL) => Math.round(LEVEL[s] * scale);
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
