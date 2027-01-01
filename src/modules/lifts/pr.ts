// PR rules (architecture.md "PRs", decisions 2026-12-13; the first day's best set from spec
// m5-polish). Pure: the server stores the result on `lift_set`, and the client runs the same
// function for its offline preview.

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
 * The set that shows the PR badge among one exercise's sets of one day (in logged order): only the
 * newest record keeps it, a beaten one gives it up (decided 2027-01-01). The stored flags, the
 * export and the PR counts still hold every set that beat the ones before it.
 */
export function badgeSetId(
  day: readonly { id: string; prKind: PrKind | null }[],
): string | undefined {
  return day.findLast((s) => s.prKind !== null)?.id;
}

/** badgeSetId for sets of several exercises and days, in logged order: every set with a badge. */
export function badgeSetIds(
  sets: readonly { id: string; exerciseId: string; date: string; prKind: PrKind | null }[],
): Set<string> {
  const newest = new Map<string, string>();
  for (const s of sets) if (s.prKind !== null) newest.set(`${s.exerciseId} ${s.date}`, s.id);
  return new Set(newest.values());
}

/**
 * The best set of an exercise's first day (decided 2026-12-17, spec m5-polish): the index in
 * `day` (the first date's sets, in PR order) and its PR kind. Warm-ups are not PRs.
 * - The highest estimated 1RM among sets with weight (reps ≤ 12): an `e1rm` PR.
 * - No such set (every weighted set over 12 reps): the heaviest weighted set, then most reps:
 *   an `e1rm` PR too (the day's best, though it has no estimate).
 * - Only 0 g sets (bodyweight): the most reps: a `reps` PR.
 * Ties go to the earliest set.
 */
function firstDayBest(day: readonly PrInputSet[]): { index: number; kind: PrKind } | null {
  let best = -1;
  let bestEst = -1;
  for (const [i, s] of day.entries()) {
    const est = s.weightG > 0 ? e1rmG(s.weightG, s.reps) : null;
    if (est !== null && est > bestEst) [best, bestEst] = [i, est];
  }
  if (best >= 0) return { index: best, kind: 'e1rm' };

  for (const [i, s] of day.entries()) {
    const b = day[best];
    if (!b || s.weightG > b.weightG || (s.weightG === b.weightG && s.reps > b.reps)) best = i;
  }
  if (best < 0) return null;
  return { index: best, kind: day[best]!.weightG > 0 ? 'e1rm' : 'reps' };
}

/**
 * PR flags for every set of ONE exercise, in PR order (date, logged time, id):
 * - every set on the exercise's first date is `firstLog`; the first date's best set (see
 *   firstDayBest: highest e1RM, else heaviest, else most reps at 0 g; ties to the earliest)
 *   is its one PR, `e1rm` (`reps` at 0 g). The other first-day sets get none;
 * - after the first date, sets compare with every earlier set (the first day's included):
 * - `reps`: an earlier set at the same rep count exists and this weight is higher than all of
 *   them (the first set at a new rep count sets the best silently);
 * - `e1rm`: reps ≤ 12 and the estimate beats the best earlier estimate (an earlier one must exist);
 * - bodyweight at 0 g: more reps than every earlier 0 g set is a `reps` PR;
 * - `both` when reps and e1rm are both true.
 */
export function computePrs(sets: readonly PrInputSet[]): PrResult[] {
  const ordered = prOrder(sets);
  const firstDate = ordered[0]?.date;
  const firstDay = ordered.filter((s) => s.date === firstDate);
  const dayBest = firstDayBest(firstDay);
  const bestId = dayBest ? firstDay[dayBest.index]!.id : null;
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

    const prKind: PrKind | null =
      firstLog && s.id === bestId
        ? dayBest!.kind
        : reps && e1rm
          ? 'both'
          : reps
            ? 'reps'
            : e1rm
              ? 'e1rm'
              : null;
    return { id: s.id, prKind, firstLog, e1rmG: est };
  });
}
