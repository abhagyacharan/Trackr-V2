// Small number helpers for the insights. Null and undefined values are skipped everywhere.

type Maybe = number | null | undefined;

const present = (values: readonly Maybe[]): number[] =>
  values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

/** Median of the present values (even count: mean of the two middle ones); null when none. */
export function median(values: readonly Maybe[]): number | null {
  const xs = present(values).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const mid = xs.length >> 1;
  return xs.length % 2 === 1 ? xs[mid]! : (xs[mid - 1]! + xs[mid]!) / 2;
}

/** Mean of the present values; null when none. */
export function mean(values: readonly Maybe[]): number | null {
  const xs = present(values);
  if (xs.length === 0) return null;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** How many values are present. */
export function countPresent(values: readonly Maybe[]): number {
  return present(values).length;
}

/** Rounded to `places` decimals (0: whole numbers). */
export function round(x: number, places = 0): number {
  const f = 10 ** places;
  const r = Math.round(x * f) / f;
  return Object.is(r, -0) ? 0 : r;
}
