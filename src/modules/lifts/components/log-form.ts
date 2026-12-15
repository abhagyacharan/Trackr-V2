// The log sheet's form logic (1b): unit labels, steps, the numbers it fills in, and the checks
// before a set is logged. Pure. The dials hold numbers in the profile's units; a set leaves
// the sheet as integer grams (displayToG), and grams come back through gToDisplay.
import { z } from 'zod';
import type { ExerciseKind } from '@/modules/exercises/catalog';
import { bestSet } from '@/modules/today/summary';
import type { SetDto } from '@/modules/today/types';
import { G_PER_LB, MAX_WEIGHT_G, displayToG, gToDisplay, stepG, type Units } from '../units';

export const MIN_REPS = 1;
export const MAX_REPS = 100;

type ExerciseShape = { kind: ExerciseKind; perDumbbell: boolean };

/** The unit the sheet logs in: "kg", "kg each" (per dumbbell), "reps + added kg" (bodyweight). */
export function unitLabel(ex: ExerciseShape, units: Units): string {
  if (ex.kind === 'bodyweight') return `reps + added ${units}`;
  return ex.perDumbbell ? `${units} each` : units;
}

/** One weight step in the shown unit: 2.5 kg, or 5 lb (stepG). */
export function weightStep(units: Units): number {
  return units === 'kg' ? stepG('kg') / 1000 : Math.round(stepG('lb') / G_PER_LB);
}

/** The heaviest weight the sheet accepts in the shown unit (1000 kg, 2204.5 lb). */
export function maxWeight(units: Units): number {
  return units === 'kg' ? MAX_WEIGHT_G / 1000 : Math.floor((MAX_WEIGHT_G / G_PER_LB) * 2) / 2;
}

export type Prefill = { weight: number | null; reps: number | null };

/**
 * What the dials start with (decisions 2026-12-13, flows "Decided" 1): today's last set of the
 * exercise, else the best set of its last session, else empty (first log). Bodyweight with
 * no added weight starts at 0.
 */
export function prefill(
  ex: { kind: ExerciseKind; lastSession: { sets: SetDto[] } | null } | null,
  setsOnDate: readonly Pick<SetDto, 'weightG' | 'reps'>[],
  units: Units,
): Prefill {
  const from = setsOnDate.at(-1) ?? (ex?.lastSession ? bestSet(ex.lastSession.sets) : null);
  if (!from) return { weight: ex?.kind === 'bodyweight' ? 0 : null, reps: null };
  return { weight: gToDisplay(from.weightG, units), reps: from.reps };
}

export type SetErrors = { weight?: string; reps?: string };

export type CheckedSet =
  { ok: true; weightG: number; reps: number } | { ok: false; errors: SetErrors };

/**
 * Checks the dials before logging (Zod at the sheet's edge; the server checks again):
 * weight 0..1000 kg (or the same in lb; bodyweight: added weight, empty = 0), reps a whole
 * number 1..100. Errors are words for under the field.
 */
/** The finest weight each unit shows (gToDisplay rounds to these). */
const DISPLAY_STEP = { kg: 0.25, lb: 0.5 } as const;

export function checkSet(input: {
  kind: ExerciseKind;
  weight: number | null;
  reps: number | null;
  units: Units;
}): CheckedSet {
  const { kind, units } = input;
  const max = maxWeight(units);
  const weightLabel = kind === 'bodyweight' ? 'Added weight' : 'Weight';
  const schema = z.object({
    weight: z
      .number({ error: `Enter a weight in ${units}.` })
      .min(0, { error: `${weightLabel} can't be below 0.` })
      .max(max, { error: `${weightLabel} must be ${max} ${units} or less.` }),
    reps: z
      .number({ error: 'Enter the reps.' })
      .int({ error: 'Reps must be a whole number.' })
      .min(MIN_REPS, { error: 'Reps must be 1 or more.' })
      .max(MAX_REPS, { error: `Reps must be ${MAX_REPS} or fewer.` }),
  });
  const parsed = schema.safeParse({
    weight: input.weight ?? (kind === 'bodyweight' ? 0 : undefined),
    reps: input.reps ?? undefined,
  });
  if (!parsed.success) {
    const errors: SetErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof SetErrors;
      errors[key] ??= issue.message;
    }
    return { ok: false, errors };
  }
  // Snap to what can be shown (0.25 kg, 0.5 lb): 82.3 kg is kept as 82.25, so a stored weight
  // never differs from the one on screen (a hidden 82.3 could make or block a PR).
  const shown = Math.round(parsed.data.weight / DISPLAY_STEP[units]) * DISPLAY_STEP[units];
  const weightG = Math.min(displayToG(shown, units), MAX_WEIGHT_G);
  return { ok: true, weightG, reps: parsed.data.reps };
}
