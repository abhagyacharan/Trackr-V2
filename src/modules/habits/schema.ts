// Inputs and error copy of the habit actions (src/modules/habits/actions.ts). Client-safe, so
// 4d can check a name before sending it and recognise the errors.
import { z } from 'zod';

/** At most this many active habits (architecture.md "Data model"). */
export const MAX_ACTIVE_HABITS = 10;
export const MAX_HABIT_NAME = 30;

/** A habit name: trimmed, 1..30 characters. */
export const HabitName = z.string().trim().min(1).max(MAX_HABIT_NAME);

export const CreateHabitInput = z.object({ name: HabitName });
export const RenameHabitInput = z.object({ id: z.uuid(), name: HabitName });
export const SetHabitArchivedInput = z.object({
  id: z.uuid(),
  archived: z.boolean(),
  /** Bringing back only: the place to put it (0 = first; past the end = last). Default: the end. */
  position: z.number().int().min(0).max(MAX_ACTIVE_HABITS).optional(),
});
/** Every active habit id, in the new order. */
export const ReorderHabitsInput = z.object({
  ids: z.array(z.uuid()).min(1).max(MAX_ACTIVE_HABITS),
});

/** The errors the habit actions return besides GUARD_ERRORS (copy for the user). */
export const HABIT_ERRORS = {
  /** A name already used by an active habit, ignoring case. */
  taken: (name: string) => `You already have ${name}.`,
  tooMany: `You can have up to ${MAX_ACTIVE_HABITS} habits. Archive one to add another.`,
  /** Missing or not the user's. */
  notFound: 'That habit is not there any more. Reload and try again.',
  /** reorderHabits: the ids are not exactly the active habits. */
  stale: 'Your habits changed. Reload and try again.',
} as const;
