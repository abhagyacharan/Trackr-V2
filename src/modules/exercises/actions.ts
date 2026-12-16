'use server';

import { and, eq, isNotNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, guarded } from '@/server/actions/guarded';
import { db } from '@/server/db';
import { exercise } from '@/server/db/schema';
import { MUSCLES, nameKey, type ExerciseKind, type Muscle } from './catalog';

export type ExerciseResult = {
  id: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  catalogKey: string | null;
};

const fields = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    // Lowercasing can lengthen a name ("İ"); the key has the same 60 limit.
    .refine((n) => nameKey(n).length <= 60),
  kind: z.enum(['weights', 'bodyweight']),
  perDumbbell: z.boolean(),
  muscle: z.enum(MUSCLES as [Muscle, ...Muscle[]]).nullable(),
};

const returning = {
  id: exercise.id,
  name: exercise.name,
  kind: exercise.kind,
  perDumbbell: exercise.perDumbbell,
  muscle: exercise.muscle,
  catalogKey: exercise.catalogKey,
};

const revalidate = () => {
  revalidatePath('/today');
  revalidatePath('/settings/split');
  revalidatePath('/onboarding');
  revalidatePath('/settings/exercises');
  revalidatePath('/progress');
};

const isUniqueViolation = (err: unknown): boolean => {
  for (let e: unknown = err, i = 0; e && i < 4; i++, e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: unknown }).code === '23505') return true;
  }
  return false;
};

/**
 * Creates one of the user's exercises. A name the user archived brings that exercise back (with
 * the kind and muscle given now), as adopting from the catalogue does; a name in use: 'name_taken'.
 */
export const createExercise = guarded(z.object(fields), async ({ userId, input }) => {
  const key = nameKey(input.name);
  try {
    const [row] = await db
      .insert(exercise)
      .values({
        userId,
        name: input.name,
        nameKey: key,
        kind: input.kind,
        perDumbbell: input.kind === 'weights' && input.perDumbbell,
        muscle: input.muscle,
      })
      .returning(returning);
    revalidate();
    return row!;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const [back] = await db
      .update(exercise)
      .set({
        archivedAt: null,
        kind: input.kind,
        perDumbbell: input.kind === 'weights' && input.perDumbbell,
        muscle: input.muscle,
      })
      .where(
        and(eq(exercise.userId, userId), eq(exercise.nameKey, key), isNotNull(exercise.archivedAt)),
      )
      .returning(returning);
    if (!back) throw new ActionError('name_taken');
    revalidate();
    return back;
  }
});

/** Edits one of the user's exercises. Not theirs: 'not_found'. Name taken by another: 'name_taken'. */
export const updateExercise = guarded(
  z.object({ id: z.uuid(), ...fields }),
  async ({ userId, input }) => {
    const key = nameKey(input.name);
    try {
      const [row] = await db
        .update(exercise)
        .set({
          name: input.name,
          nameKey: key,
          kind: input.kind,
          perDumbbell: input.kind === 'weights' && input.perDumbbell,
          muscle: input.muscle,
        })
        .where(and(eq(exercise.id, input.id), eq(exercise.userId, userId)))
        .returning(returning);
      if (!row) throw new ActionError('not_found');
      revalidate();
      return row;
    } catch (err) {
      if (isUniqueViolation(err)) throw new ActionError('name_taken');
      throw err;
    }
  },
);

/** Archives or unarchives one of the user's exercises. Not theirs: 'not_found'. */
export const setExerciseArchived = guarded(
  z.object({ id: z.uuid(), archived: z.boolean() }),
  async ({ userId, input }) => {
    const [row] = await db
      .update(exercise)
      .set({ archivedAt: input.archived ? new Date() : null })
      .where(and(eq(exercise.id, input.id), eq(exercise.userId, userId)))
      .returning(returning);
    if (!row) throw new ActionError('not_found');
    revalidate();
    return row;
  },
);
