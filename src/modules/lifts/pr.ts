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
 * What a set is ranked by, in grams: its estimated 1RM, and for a set past 12 reps the estimate at
 * 12. That is the least such a set proves, so 60 × 15 ranks above 60 × 10 (84 against 80) without
 * trusting Epley where it is off. Never shown or stored: `e1rmG` stays null past 12 reps.
 */
export const rankG = (weightG: number, reps: number): number =>
  e1rmG(weightG, Math.min(reps, E1RM_MAX_REPS))!;

/** The best of the sets before: rep count → heaviest weight_g at that count. */
type Bests = ReadonlyMap<number, number>;

/** An earlier set had at least this weight for at least this many reps: nothing new was shown. */
const covered = (before: Bests, weightG: number, reps: number): boolean =>
  [...before].some(([r, w]) => r >= reps && w >= weightG);

/**
 * Whether a set ranks above every set before it. Past 12 reps an equal rank is enough (the set is
 * worth more than its rank), so 60 × 18 beats 60 × 15.
 */
function outranks(before: Bests, weightG: number, reps: number): boolean {
  if (covered(before, weightG, reps)) return false;
  const rank = rankG(weightG, reps);
  const best = Math.max(...[...before].map(([r, w]) => rankG(w, r)));
  return rank > best || (rank === best && weightG > 0 && reps > E1RM_MAX_REPS);
}

/**
 * The PR kind of a set after an exercise's first day, against the sets before it:
 * - none when an earlier set covers it (at least the weight for at least the reps);
 * - `reps`: an earlier set at the same rep count exists and this weight is higher (the first set at
 *   a new rep count sets the best silently); or more reps at 0 g than every earlier 0 g set;
 * - `e1rm`: it ranks above every earlier set (see rankG; an earlier one must exist);
 * - `both` when both are true.
 * `zeroBefore`: some earlier set was at 0 g.
 */
export function prKindAfter(
  before: Bests,
  zeroBefore: boolean,
  { weightG, reps }: Pick<PrInputSet, 'weightG' | 'reps'>,
): PrKind | null {
  if (before.size === 0 || covered(before, weightG, reps)) return null;
  const byReps = before.has(reps) || (weightG === 0 && zeroBefore);
  const byRank = outranks(before, weightG, reps);
  return byReps && byRank ? 'both' : byReps ? 'reps' : byRank ? 'e1rm' : null;
}

/**
 * The best set of an exercise's first day (decided 2026-12-17, spec m5-polish): its id and PR
 * kind. Warm-ups are not PRs.
 * - With weight on any set: the highest ranked weighted set, an `e1rm` PR.
 * - Only 0 g sets (bodyweight): the most reps, a `reps` PR.
 * Ties go to the earliest set.
 */
function firstDayBest(day: readonly PrInputSet[]): { id: string; kind: PrKind } | null {
  const weighted = day.filter((s) => s.weightG > 0);
  let best: PrInputSet | undefined;
  for (const s of weighted.length > 0 ? weighted : day) {
    if (
      !best ||
      (s.weightG > 0
        ? outranks(new Map([[best.reps, best.weightG]]), s.weightG, s.reps)
        : s.reps > best.reps)
    ) {
      best = s;
    }
  }
  return best ? { id: best.id, kind: best.weightG > 0 ? 'e1rm' : 'reps' } : null;
}

/**
 * PR flags for every set of ONE exercise, in PR order (date, logged time, id):
 * - every set on the exercise's first date is `firstLog`; that day's best set (firstDayBest) is its
 *   one PR, the others get none;
 * - after the first date, sets compare with every earlier set, the first day's included
 *   (prKindAfter).
 */
export function computePrs(sets: readonly PrInputSet[]): PrResult[] {
  const ordered = prOrder(sets);
  const firstDate = ordered[0]?.date;
  const dayBest = firstDayBest(ordered.filter((s) => s.date === firstDate));
  const before = new Map<number, number>();
  let zeroBefore = false;

  return ordered.map((s) => {
    const firstLog = s.date === firstDate;
    const prKind = firstLog
      ? s.id === dayBest?.id
        ? dayBest.kind
        : null
      : prKindAfter(before, zeroBefore, s);
    before.set(s.reps, Math.max(before.get(s.reps) ?? 0, s.weightG));
    if (s.weightG === 0) zeroBefore = true;
    return { id: s.id, prKind, firstLog, e1rmG: e1rmG(s.weightG, s.reps) };
  });
}
