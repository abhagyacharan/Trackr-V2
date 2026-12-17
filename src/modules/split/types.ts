// The whole split editor state, returned by every split action (wp3) and read by 0k/4b/4c (wp5).
// Frozen contract (spec m1-core-loop "Frozen contracts"): fields may be added, never renamed.
import type { ExerciseKind, Muscle, Subgroup } from '@/modules/exercises/catalog';

export type SplitEditorExerciseDto = {
  id: string;
  name: string;
  muscle: Muscle | null;
  /** A subgroup of `muscle`; null: Other. */
  subgroup: Subgroup | null;
  kind: ExerciseKind;
  perDumbbell: boolean;
  catalogKey: string | null;
};

export type SplitEditorDayDto = {
  id: string;
  name: string;
  isRest: boolean;
  /** 0-based rotation order. */
  position: number;
  /** In the day's order. Always empty on a Rest entry. */
  exercises: SplitEditorExerciseDto[];
};

export type SplitEditorDto = {
  days: SplitEditorDayDto[];
  /** The user's own exercises for the picker, A–Z: made by them, or adopted from the catalogue and
   * renamed; never archived. */
  custom: SplitEditorExerciseDto[];
};
