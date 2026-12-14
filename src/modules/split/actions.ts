'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, guarded } from '@/server/actions/guarded';
import { createLimiter } from '@/server/rate-limit';
import { db } from '@/server/db';
import { exercise, splitDay, splitDayExercise } from '@/server/db/schema';
import {
  adoptCatalogExercise,
  getSplitEditor,
  lockUser,
  renumberDayExercises,
  renumberDays,
} from '@/server/data/split';
import { splitDaysOf, type Q } from '@/server/data/lifts';

// Every action returns the whole editor state (SplitEditorDto). Errors: 'not_found' (missing or
// not the user's), 'invalid' (wrong ids, or exercises on a Rest day).

const dayName = z.string().trim().min(1).max(30);

const revalidate = () => {
  revalidatePath('/today');
  revalidatePath('/settings/split');
  revalidatePath('/onboarding');
};

/** Runs `fn` in a transaction holding the user's split lock, then returns the editor state. */
async function edit(userId: string, fn: (tx: Q) => Promise<void>) {
  const data = await db.transaction(async (tx) => {
    await lockUser(tx, userId);
    await fn(tx);
    return getSplitEditor(userId, tx);
  });
  revalidate();
  return data;
}

async function ownedDay(q: Q, userId: string, id: string) {
  const [day] = await q
    .select({ id: splitDay.id, isRest: splitDay.isRest })
    .from(splitDay)
    .where(and(eq(splitDay.id, id), eq(splitDay.userId, userId)));
  if (!day) throw new ActionError('not_found');
  return day;
}

async function dayExerciseIds(q: Q, userId: string, dayId: string): Promise<string[]> {
  const rows = await q
    .select({ id: splitDayExercise.exerciseId })
    .from(splitDayExercise)
    .where(and(eq(splitDayExercise.splitDayId, dayId), eq(splitDayExercise.userId, userId)))
    .orderBy(splitDayExercise.position, splitDayExercise.exerciseId);
  return rows.map((r) => r.id);
}

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));

// Editing a split is many small changes (0k after a template, 4b, 4c): its actions share their
// own limit, higher than the default 30 a minute.
const MAX_SPLIT_DAYS = 31;
const SPLIT_LIMITER = createLimiter({ limit: 120, windowMs: 60_000 });
const guardedSplit: typeof guarded = (schema, fn) =>
  guarded(schema, fn, { limiter: SPLIT_LIMITER });

/** Appends a day to the end of the rotation. */
export const createSplitDay = guardedSplit(
  z.object({ name: dayName, isRest: z.boolean() }),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      const days = await splitDaysOf(tx, userId);
      // A rotation longer than a month is a mistake, and keeps positions small.
      if (days.length >= MAX_SPLIT_DAYS) throw new ActionError('invalid');
      await tx.insert(splitDay).values({
        userId,
        position: days.length,
        name: input.name,
        isRest: input.isRest,
      });
    }),
);

export const renameSplitDay = guardedSplit(
  z.object({ id: z.uuid(), name: dayName }),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      await ownedDay(tx, userId, input.id);
      await tx
        .update(splitDay)
        .set({ name: input.name })
        .where(and(eq(splitDay.id, input.id), eq(splitDay.userId, userId)));
    }),
);

/** Deletes a day (its exercise links go too; workout days that pointed at it lose the link). */
export const deleteSplitDay = guardedSplit(z.object({ id: z.uuid() }), ({ userId, input }) =>
  edit(userId, async (tx) => {
    await ownedDay(tx, userId, input.id);
    await tx.delete(splitDay).where(and(eq(splitDay.id, input.id), eq(splitDay.userId, userId)));
    const rest = await splitDaysOf(tx, userId);
    await renumberDays(
      tx,
      userId,
      rest.map((d) => d.id),
    );
  }),
);

/** `ids` must be exactly the user's day ids, each once. */
export const reorderSplitDays = guardedSplit(
  z.object({ ids: z.array(z.uuid()).max(50) }),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      const days = await splitDaysOf(tx, userId);
      if (
        !sameSet(
          input.ids,
          days.map((d) => d.id),
        )
      )
        throw new ActionError('invalid');
      await renumberDays(tx, userId, input.ids);
    }),
);

/** Adds an exercise (the user's own, or a catalogue key to adopt) to a day, at the end. */
export const addDayExercise = guardedSplit(
  z.union([
    z.object({ dayId: z.uuid(), exerciseId: z.uuid() }),
    z.object({ dayId: z.uuid(), catalogKey: z.string().min(1).max(80) }),
  ]),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      const day = await ownedDay(tx, userId, input.dayId);
      if (day.isRest) throw new ActionError('invalid');
      let exerciseId: string;
      if ('exerciseId' in input) {
        const [mine] = await tx
          .select({ id: exercise.id })
          .from(exercise)
          .where(and(eq(exercise.id, input.exerciseId), eq(exercise.userId, userId)));
        if (!mine) throw new ActionError('not_found');
        exerciseId = mine.id;
      } else {
        const id = await adoptCatalogExercise(tx, userId, input.catalogKey);
        if (!id) throw new ActionError('not_found');
        exerciseId = id;
      }
      const current = await dayExerciseIds(tx, userId, day.id);
      if (current.includes(exerciseId)) return;
      await tx
        .insert(splitDayExercise)
        .values({ splitDayId: day.id, exerciseId, userId, position: current.length });
    }),
);

/** Removing an exercise that is not in the day does nothing. */
export const removeDayExercise = guardedSplit(
  z.object({ dayId: z.uuid(), exerciseId: z.uuid() }),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      await ownedDay(tx, userId, input.dayId);
      await tx
        .delete(splitDayExercise)
        .where(
          and(
            eq(splitDayExercise.splitDayId, input.dayId),
            eq(splitDayExercise.exerciseId, input.exerciseId),
            eq(splitDayExercise.userId, userId),
          ),
        );
      await renumberDayExercises(
        tx,
        userId,
        input.dayId,
        await dayExerciseIds(tx, userId, input.dayId),
      );
    }),
);

/** `exerciseIds` must be exactly the day's exercises, each once. */
export const reorderDayExercises = guardedSplit(
  z.object({ dayId: z.uuid(), exerciseIds: z.array(z.uuid()).max(100) }),
  ({ userId, input }) =>
    edit(userId, async (tx) => {
      await ownedDay(tx, userId, input.dayId);
      const current = await dayExerciseIds(tx, userId, input.dayId);
      if (!sameSet(input.exerciseIds, current)) throw new ActionError('invalid');
      await renumberDayExercises(tx, userId, input.dayId, input.exerciseIds);
    }),
);
