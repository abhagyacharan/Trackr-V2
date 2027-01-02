// M8 workouts (spec m8-workouts "Contracts (frozen)"). Fields may be added; never renamed or
// removed. Client-safe.
import type { Muscle } from '@/modules/exercises/catalog';
import type { ReadyDto } from '@/modules/insights/types';
import type { ExerciseDto, SetDto } from '@/modules/today/types';

/** In the order the Start sheet shows them. */
export const WORKOUT_KINDS = [
  'weights',
  'running',
  'walking',
  'cycling',
  'swimming',
  'badminton',
  'other',
] as const;
export type WorkoutKind = (typeof WORKOUT_KINDS)[number];

/** ISO instants; an open pause has `to: null` and is last. */
export type Pause = { from: string; to: string | null };

export type WorkoutDto = {
  /** Client-made UUIDv7. */
  id: string;
  kind: WorkoutKind;
  /**
   * The user's own name for it (Rename). Null: none. Left out of copies kept from before names
   * existed: not known here. Added 2027-01-02.
   */
  name?: string | null;
  /** Floating date it started, YYYY-MM-DD (worked out by the server). */
  date: string;
  startedAt: string;
  /** Null while it runs. */
  endedAt: string | null;
  pauses: Pause[];
};

export type MuscleSets = Partial<Record<Muscle | 'none', number>>;

export type WorkoutRow = WorkoutDto & {
  /**
   * Its name. Without one, weights: the split day recorded for the date, else "Weight training";
   * others: the kind.
   */
  title: string;
  /** End (or now) minus start minus pauses. */
  activeMs: number;
  /** Sets logged inside it, bodyweight ones included. */
  sets: number;
  /** Weight times reps in grams: both dumbbells counted, bodyweight exercises left out. */
  totalG: number;
  /** Sets inside it with a PR, a lift's first day left out (a first time has nothing to beat). */
  prs: number;
  /** Sets per muscle group; `none`: exercises without one. Added 2027-01-02. */
  muscles?: MuscleSets;
  avgBpm: number | null;
};

/**
 * none: no Google connection. denied: no heart scope. full / sparse: readings (heart-state.ts).
 * waiting: none yet, and it runs or ended under 48 hours ago. missing: none came.
 * expired: not read yet, and Google ended the connection, so it needs a reconnect.
 */
export type HeartState = 'full' | 'sparse' | 'waiting' | 'missing' | 'expired' | 'none' | 'denied';

export type WorkoutHeart = {
  state: HeartState;
  avg: number | null;
  max: number | null;
  caloriesKcal: number | null;
  stepS: 15;
  /** From startedAt, one per step; empty unless `full`. */
  series: (number | null)[];
};

export type WorkoutSummary = {
  workout: WorkoutRow;
  /** The last finished one before it of the same kind and title. */
  previous: WorkoutRow | null;
  /** Ready on its date; null without a sleep or heart grant. */
  ready: ReadyDto | null;
  /** In logged order. */
  sets: SetDto[];
  /** The exercises of `sets`, by name; `lastSession` is before the workout's date. */
  exercises: ExerciseDto[];
  /**
   * Per exercise of `sets`, rep count → heaviest weight_g over every set ever, later ones
   * included: what "next, try" has to beat. Added 2027-01-02.
   */
  bests?: Record<string, Record<number, number>>;
  heart: WorkoutHeart;
};

/** GET /api/workouts: finished ones, newest first. `next` is the following page's `before`. */
export type WorkoutPage = { items: WorkoutRow[]; next: string | null };
