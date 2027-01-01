// POST /api/sync contract (architecture.md "HTTP endpoints" and the Mutation table; spec
// m1-core-loop "Frozen contracts"). Every logging write goes through here. Fields may be
// added; never renamed or removed.
import { z } from 'zod';
import type { PrKind } from '@/modules/lifts/pr';
import { MAX_WEIGHT_G } from '@/modules/lifts/units';
import { WorkoutInput } from '@/modules/workouts/schema';

/** Ids the client makes (sets, adopted exercises, mutations) are UUIDv7. */
export const ClientId = z.uuidv7();
/** Ids of rows the server may have made (exercises from 1e, split days) are any UUID. */
export const RowId = z.uuid();
/** Floating date, YYYY-MM-DD (the server also checks the accepted range). */
export const FloatingDate = z.iso.date();

export const MAX_MUTATIONS = 100;

const base = {
  /** The mutation's own id (UUIDv7): what `applied` and `rejected` report. */
  mid: ClientId,
};

export const SetUpsert = z.object({
  ...base,
  type: z.literal('set.upsert'),
  set: z.object({
    id: ClientId,
    exerciseId: RowId,
    date: FloatingDate,
    weightG: z.int().min(0).max(MAX_WEIGHT_G),
    reps: z.int().min(1).max(100),
    /** The client's clock when logged, ISO 8601 with an offset or Z. */
    loggedAt: z.iso.datetime({ offset: true }),
  }),
});

export const SetDelete = z.object({
  ...base,
  type: z.literal('set.delete'),
  id: ClientId,
});

export const DayChoose = z.object({
  ...base,
  type: z.literal('day.choose'),
  date: FloatingDate,
  /** null clears the choice. */
  splitDayId: RowId.nullable(),
});

export const ExerciseAdopt = z.object({
  ...base,
  type: z.literal('exercise.adopt'),
  /** The new exercise row's id, made by the client so a replay is harmless. */
  id: ClientId,
  catalogKey: z.string().min(1).max(80),
});

/** Ticks (done) or unticks one of the user's active habits for a date. */
export const HabitTick = z.object({
  ...base,
  type: z.literal('habit.tick'),
  habitId: RowId,
  date: FloatingDate,
  done: z.boolean(),
});

/**
 * A workout's whole state (M8): start, pause, resume, finish, undo finish and new times are all
 * this. The server works out its `date` and keeps one running per user: the one started last;
 * the other ends at its last set, so a stored workout can differ from what was sent.
 */
export const WorkoutUpsert = z.object({
  ...base,
  type: z.literal('workout.upsert'),
  workout: WorkoutInput,
});

/** Deletes a workout and its heart rate; the sets logged in it stay. */
export const WorkoutDelete = z.object({
  ...base,
  type: z.literal('workout.delete'),
  id: ClientId,
});

export const MutationSchema = z.discriminatedUnion('type', [
  SetUpsert,
  SetDelete,
  DayChoose,
  ExerciseAdopt,
  HabitTick,
  WorkoutUpsert,
  WorkoutDelete,
]);
export type Mutation = z.infer<typeof MutationSchema>;

export const SyncRequest = z.object({
  mutations: z.array(MutationSchema).min(1).max(MAX_MUTATIONS),
});
export type SyncRequest = z.infer<typeof SyncRequest>;

/** Why a mutation was rejected. A rejected mutation will never apply: drop it from the queue. */
export type SyncError =
  /** The input did not match MutationSchema. */
  | 'invalid'
  /**
   * The set, exercise, split day, habit, workout or catalogue key is not the user's (or does
   * not exist); habit.tick also answers this for an archived habit.
   */
  | 'not_found'
  /**
   * The date is outside 2000-01-01..today + 1 in the profile's time zone; workout.upsert also
   * answers this for a start more than 5 minutes in the future.
   */
  | 'invalid_date'
  /** exercise.adopt: the user already has an exercise with that name. */
  | 'exercise_exists'
  /** exercise.adopt: the id is already used by another row. */
  | 'id_taken'
  /** day.choose: the date already has sets under another split day (the trained-day lock). */
  | 'day_trained';

/**
 * A mutation in neither `applied` nor `rejected` was not applied because the server failed:
 * keep it queued and send it again. The server stops at the first such failure, so everything
 * after it is unreported too and order is kept.
 */
export type SyncResponse = {
  /** `mid` of each mutation applied (replays of applied mutations included). */
  applied: string[];
  /** `mid` of each mutation rejected, with why. Final: drop these from the queue. */
  rejected: { id: string; error: SyncError | (string & {}) }[];
  /**
   * The server's PR flags: for each exercise the batch touched, every set of that exercise
   * dated on or after the earliest date the batch touched for it (earlier sets cannot change).
   * Replaces the client's preview.
   */
  sets: { id: string; prKind: PrKind | null; firstLog: boolean }[];
};
