import { and, asc, eq, isNull } from 'drizzle-orm';
import { catalogExercise, nameKey } from '@/modules/exercises/catalog';
import type { SplitEditorDto } from '@/modules/split/types';
import { db } from '../db';
import { exercise, profile, splitDay, splitDayExercise } from '../db/schema';
import { splitDaysOf, type Q } from './lifts';

/**
 * Serialises changes to one user's split: takes a row lock on their profile for the rest of
 * the transaction. Call first inside `db.transaction`.
 */
export async function lockUser(q: Q, userId: string): Promise<void> {
  await q
    .select({ id: profile.userId })
    .from(profile)
    .where(eq(profile.userId, userId))
    .for('update');
}

/** The user's split with each day's exercises in order. Filtered by `userId`. */
export async function getSplitEditor(userId: string, q: Q = db): Promise<SplitEditorDto> {
  const [days, rows, own] = await Promise.all([
    splitDaysOf(q, userId),
    q
      .select({
        dayId: splitDayExercise.splitDayId,
        id: exercise.id,
        name: exercise.name,
        muscle: exercise.muscle,
        subgroup: exercise.subgroup,
        kind: exercise.kind,
        perDumbbell: exercise.perDumbbell,
        catalogKey: exercise.catalogKey,
      })
      .from(splitDayExercise)
      .innerJoin(
        exercise,
        and(eq(exercise.id, splitDayExercise.exerciseId), eq(exercise.userId, userId)),
      )
      .where(eq(splitDayExercise.userId, userId))
      .orderBy(asc(splitDayExercise.position), asc(exercise.name)),
    q
      .select({
        id: exercise.id,
        name: exercise.name,
        muscle: exercise.muscle,
        subgroup: exercise.subgroup,
        kind: exercise.kind,
        perDumbbell: exercise.perDumbbell,
        catalogKey: exercise.catalogKey,
      })
      .from(exercise)
      .where(and(eq(exercise.userId, userId), isNull(exercise.archivedAt)))
      .orderBy(asc(exercise.nameKey)),
  ]);
  // The picker lists the catalogue by its own names; a catalogue exercise the user renamed is
  // only findable by its new name, so it counts as one of theirs.
  const custom = own.filter(
    (e) => !e.catalogKey || nameKey(catalogExercise(e.catalogKey)?.name ?? '') !== nameKey(e.name),
  );
  return {
    days: days.map((d) => ({
      ...d,
      exercises: rows
        .filter((r) => r.dayId === d.id)
        .map((r) => ({
          id: r.id,
          name: r.name,
          muscle: r.muscle,
          subgroup: r.subgroup,
          kind: r.kind,
          perDumbbell: r.perDumbbell,
          catalogKey: r.catalogKey,
        })),
    })),
    custom,
  };
}

/**
 * The user's exercise row for a catalogue key: the existing one with the same name (archived
 * or not; an archived one is unarchived) or a new one adopted from the catalogue. Returns null
 * for an unknown key.
 */
export async function adoptCatalogExercise(
  q: Q,
  userId: string,
  catalogKey: string,
): Promise<string | null> {
  const entry = catalogExercise(catalogKey);
  if (!entry) return null;
  const key = nameKey(entry.name);
  const find = () =>
    q
      .select({ id: exercise.id, archivedAt: exercise.archivedAt })
      .from(exercise)
      .where(and(eq(exercise.userId, userId), eq(exercise.nameKey, key)))
      .limit(1);
  let [row] = await find();
  if (!row) {
    await q
      .insert(exercise)
      .values({
        userId,
        name: entry.name,
        nameKey: key,
        kind: entry.kind,
        perDumbbell: entry.perDumbbell,
        muscle: entry.muscle,
        subgroup: entry.subgroup,
        catalogKey: entry.key,
      })
      .onConflictDoNothing();
    [row] = await find();
  }
  if (!row) return null;
  if (row.archivedAt) {
    await q
      .update(exercise)
      .set({ archivedAt: null })
      .where(and(eq(exercise.id, row.id), eq(exercise.userId, userId)));
  }
  return row.id;
}

/** Rewrites the positions of the user's split days to 0..n in the given order. */
export async function renumberDays(q: Q, userId: string, orderedIds: string[]): Promise<void> {
  for (const [position, id] of orderedIds.entries()) {
    await q
      .update(splitDay)
      .set({ position })
      .where(and(eq(splitDay.id, id), eq(splitDay.userId, userId)));
  }
}

/** Rewrites the positions of one day's exercises to 0..n in the given order. */
export async function renumberDayExercises(
  q: Q,
  userId: string,
  dayId: string,
  orderedIds: string[],
): Promise<void> {
  for (const [position, exerciseId] of orderedIds.entries()) {
    await q
      .update(splitDayExercise)
      .set({ position })
      .where(
        and(
          eq(splitDayExercise.splitDayId, dayId),
          eq(splitDayExercise.exerciseId, exerciseId),
          eq(splitDayExercise.userId, userId),
        ),
      );
  }
}
