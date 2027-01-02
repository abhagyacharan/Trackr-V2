// What to try the next time a lift is done (screen 3d, decisions 2027-01-02). Pure.
import type { ExerciseKind } from '@/modules/exercises/catalog';
import { E1RM_MAX_REPS, prKindAfter, rankG } from './pr';
import { displayToG, gToDisplay, MAX_WEIGHT_G, stepG, type Units } from './units';

/** The next weight is offered when it takes at least this many reps to beat the best. */
const MIN_REPS = 6;
/** The most reps one set can have (src/modules/sync/schema.ts). */
const MAX_REPS = 100;

/**
 * One more rep than the best set ever; or, once that set has 12 reps, the next weight up (2.5 kg or
 * 5 lb) with the fewest reps that beat it, when that is 6 or more (fewer means the step is too big).
 * Bodyweight lifts: always one more rep. `bests`: rep count → heaviest weight_g over every set so
 * far. The answer is always a PR by prKindAfter; null when there is no set, or none can be.
 */
export function nextTry(
  bests: Readonly<Record<number, number>>,
  kind: ExerciseKind,
  units: Units,
): { weightG: number; reps: number } | null {
  const before = new Map(Object.entries(bests).map(([reps, weightG]) => [Number(reps), weightG]));
  let best: { weightG: number; reps: number } | null = null;
  for (const [reps, weightG] of before) {
    const diff = best ? rankG(weightG, reps) - rankG(best.weightG, best.reps) : 1;
    // Past 12 reps equal weights rank the same: the one with more reps is the better set.
    if (diff > 0 || (diff === 0 && reps > best!.reps)) best = { weightG, reps };
  }
  if (!best) return null;
  const zeroBefore = [...before.values()].includes(0);
  const kindOf = (weightG: number, reps: number) =>
    prKindAfter(before, zeroBefore, { weightG, reps });

  if (kind === 'weights' && best.weightG > 0 && best.reps >= E1RM_MAX_REPS) {
    const step = gToDisplay(stepG(units), units);
    const weightG = displayToG(gToDisplay(best.weightG, units) + step, units);
    if (weightG <= MAX_WEIGHT_G) {
      for (let reps = 1; reps <= E1RM_MAX_REPS; reps++) {
        // By its rank, not as the heaviest at a rep count nobody trains for.
        const pr = kindOf(weightG, reps);
        if (pr !== 'e1rm' && pr !== 'both') continue;
        if (reps >= MIN_REPS) return { weightG, reps };
        break;
      }
    }
  }
  const more = { weightG: best.weightG, reps: best.reps + 1 };
  return more.reps <= MAX_REPS && kindOf(more.weightG, more.reps) !== null ? more : null;
}
