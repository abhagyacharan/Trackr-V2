import type { ReadyDto } from '@/modules/insights/types';
// GET /api/today → { ok: true, data: TodayBootstrap } (architecture.md "HTTP endpoints",
// spec m1-core-loop "Frozen contracts"). Fields may be added; never renamed or removed.
import type { ExerciseKind, Muscle, Subgroup } from '@/modules/exercises/catalog';
import type { PrKind } from '@/modules/lifts/pr';
import type { Units } from '@/modules/lifts/units';
import type { HabitTodayDto, WeekDto } from '@/modules/progress/types';
import type { WorkoutDto } from '@/modules/workouts/types';

export type { PrKind } from '@/modules/lifts/pr';

export type SetDto = {
  /** Client-made UUIDv7. */
  id: string;
  exerciseId: string;
  /** Floating date, YYYY-MM-DD. */
  date: string;
  /** Integer grams (added weight for bodyweight exercises). */
  weightG: number;
  reps: number;
  /** The server's PR flag (stored on the set, recomputed on every edit). */
  prKind: PrKind | null;
  firstLog: boolean;
  /** ISO timestamp (UTC), the client's clock when logged. */
  loggedAt: string;
};

export type ExerciseDto = {
  id: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  /** A subgroup of `muscle` (stored; adopted ones copy the catalogue's); null: Other. */
  subgroup: Subgroup | null;
  /** The catalogue entry it was adopted from; null for the user's own. */
  catalogKey: string | null;
  /** The latest earlier date with sets of this exercise, and its sets in logged order. */
  lastSession: { date: string; sets: SetDto[] } | null;
  /** Rep count → heaviest weight_g at that count, over every set up to and including `date`. */
  bestByReps: Record<number, number>;
  /** Best estimated 1RM (grams) over every set up to and including `date`; null if none. */
  bestE1rmG: number | null;
  /** Archived exercises appear only when they have sets on `date`. Added in wp2. */
  archived: boolean;
};

export type SplitDayDto = {
  id: string;
  name: string;
  isRest: boolean;
  /** 0-based rotation order. */
  position: number;
  /** The day's exercise ids in their order. */
  exerciseIds: string[];
  /** Latest date (≤ `date`) this day was done with at least one set; null if never. */
  lastTrained: string | null;
  /**
   * The date it was done before `lastTrained`; null if never, left out of older cached copies. What
   * next up follows once the latest one is renamed away (workouts/rename.ts). Added 2027-01-02.
   */
  trainedBefore?: string | null;
};

export type TodayBootstrap = {
  /** The date asked for (floating, YYYY-MM-DD). */
  date: string;
  /** daysPerWeek: the streak target (1..7; 3 until onboarding sets it). Added in M2. */
  profile: { units: Units; timeZone: string; daysPerWeek: number };
  /** In rotation order. Empty: no split. */
  splitDays: SplitDayDto[];
  /** workout_day.split_day_id for `date`: chosen with day.choose or recorded by the first set. */
  chosenDayId: string | null;
  /**
   * What Today shows (src/modules/today/next-up.ts). `dayId` null: no split. On a Rest entry
   * `isRest` is true and `trainAnyway` is the id of the next training day (else null).
   */
  nextUp: { dayId: string | null; isRest: boolean; trainAnyway: string | null };
  /** At least one set on `date`. */
  trainedToday: boolean;
  /** The user's exercises (not the catalogue: the client merges it), by name. */
  exercises: ExerciseDto[];
  /** Every set on `date`, in logged order. */
  todaySets: SetDto[];
  /** `fitbitReconnect`: the Google connection is expired (M3; absent in older cached copies). */
  banners: { verifyEmail: boolean; fitbitReconnect: boolean };
  /** Active habits by position, each ticked on `date` or not. Added in M2. */
  habits: HabitTodayDto[];
  /**
   * The ISO week of today in the profile's time zone (not of `date`), for the streak card:
   * rebuild the StreakDto with streakFromWeek (src/modules/progress/streak.ts). Added in M2.
   */
  week: WeekDto;
  /** M7 Ready to train (spec m7-insights §1); null when neither sleep nor heart is granted: no card. */
  ready: ReadyDto | null;
  /** M8: the running workout, whatever its date; null when none runs (absent in older cached copies). */
  workout: WorkoutDto | null;
};
