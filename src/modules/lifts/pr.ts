// PR rules (architecture.md "PRs", decisions 2026-12-13). Pure: the server stores the result
// on `lift_set`, and the client runs the same function for its offline preview.

export type PrKind = 'reps' | 'e1rm' | 'both';

/** Sets of 12 reps or fewer get an estimated 1RM. */
export const E1RM_MAX_REPS = 12;

export type PrInputSet = {
  id: string;
  /** Floating date, YYYY-MM-DD. */
  date: string;
  /** ISO timestamp (or Date): the client's clock when logged. */
  loggedAt: string | Date;
  weightG: number;
  reps: number;
};

export type PrResult = {
  id: string;
  prKind: PrKind | null;
  firstLog: boolean;
  /** Epley estimate in integer grams, null when reps > 12. */
  e1rmG: number | null;
};

/** Epley: weight × (1 + reps / 30), rounded to whole grams; null over 12 reps. */
export function e1rmG(weightG: number, reps: number): number | null {
  if (reps > E1RM_MAX_REPS) return null;
  return Math.round((weightG * (30 + reps)) / 30);
}

const ms = (t: string | Date) => (t instanceof Date ? t.getTime() : Date.parse(t));

/** Sets of one exercise in PR order: date, then logged time, then id. */
export function prOrder<T extends PrInputSet>(sets: readonly T[]): T[] {
  return [...sets].sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      ms(a.loggedAt) - ms(b.loggedAt) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * PR flags for every set of ONE exercise, in PR order (date, logged time, id):
 * - every set on the exercise's first date is `firstLog`, and gets no PR;
 * - `reps`: an earlier set at the same rep count exists and this weight is higher than all of
 *   them (the first set at a new rep count sets the best silently);
 * - `e1rm`: reps ≤ 12 and the estimate beats the best earlier estimate (an earlier one must exist);
 * - bodyweight at 0 g: more reps than every earlier 0 g set is a `reps` PR;
 * - `both` when reps and e1rm are both true.
 */
export function computePrs(sets: readonly PrInputSet[]): PrResult[] {
  const ordered = prOrder(sets);
  const firstDate = ordered[0]?.date;
  const bestByReps = new Map<number, number>();
  let bestE1rm: number | null = null;
  let bestRepsAtZero: number | null = null;

  return ordered.map((s) => {
    const est = e1rmG(s.weightG, s.reps);
    const firstLog = s.date === firstDate;
    let reps = false;
    let e1rm = false;

    if (!firstLog) {
      const prevAtReps = bestByReps.get(s.reps);
      if (prevAtReps !== undefined && s.weightG > prevAtReps) reps = true;
      if (s.weightG === 0 && bestRepsAtZero !== null && s.reps > bestRepsAtZero) reps = true;
      if (est !== null && bestE1rm !== null && est > bestE1rm) e1rm = true;
    }

    bestByReps.set(s.reps, Math.max(bestByReps.get(s.reps) ?? 0, s.weightG));
    if (est !== null) bestE1rm = Math.max(bestE1rm ?? 0, est);
    if (s.weightG === 0) bestRepsAtZero = Math.max(bestRepsAtZero ?? 0, s.reps);

    const prKind: PrKind | null = reps && e1rm ? 'both' : reps ? 'reps' : e1rm ? 'e1rm' : null;
    return { id: s.id, prKind, firstLog, e1rmG: est };
  });
}
