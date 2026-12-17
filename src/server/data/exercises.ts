import { and, asc, eq, sql } from 'drizzle-orm';
import type { ExerciseListItem } from '@/modules/progress/types';
import { db } from '../db';
import { exercise, liftSet } from '../db/schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OwnedExercise = Pick<
  ExerciseListItem,
  'id' | 'name' | 'kind' | 'perDumbbell' | 'muscle' | 'archived'
>;

/**
 * One of the signed-in user's exercises (archived too), or null when the id is malformed,
 * missing or another user's: the same answer (404, screen 9a).
 */
export async function getOwnedExercise(
  userId: string,
  exerciseId: string,
): Promise<OwnedExercise | null> {
  if (!UUID_RE.test(exerciseId)) return null;
  const [row] = await db
    .select({
      id: exercise.id,
      name: exercise.name,
      kind: exercise.kind,
      perDumbbell: exercise.perDumbbell,
      muscle: exercise.muscle,
      archivedAt: exercise.archivedAt,
    })
    .from(exercise)
    .where(and(eq(exercise.id, exerciseId), eq(exercise.userId, userId)))
    .limit(1);
  if (!row) return null;
  const { archivedAt, ...rest } = row;
  return { ...rest, archived: archivedAt != null };
}

/**
 * The user's exercises for 4e (active and archived), A–Z ignoring case, each with the number
 * of distinct dates it was logged on and the latest one. Catalogue entries appear only once
 * adopted (they are rows then).
 */
export async function getExerciseList(userId: string): Promise<ExerciseListItem[]> {
  const stats = db
    .select({
      exerciseId: liftSet.exerciseId,
      daysLogged: sql<number>`count(distinct ${liftSet.date})`.as('days_logged'),
      lastLogged: sql<string>`max(${liftSet.date})`.as('last_logged'),
    })
    .from(liftSet)
    .where(eq(liftSet.userId, userId))
    .groupBy(liftSet.exerciseId)
    .as('stats');

  const rows = await db
    .select({
      id: exercise.id,
      name: exercise.name,
      kind: exercise.kind,
      perDumbbell: exercise.perDumbbell,
      muscle: exercise.muscle,
      subgroup: exercise.subgroup,
      archivedAt: exercise.archivedAt,
      daysLogged: stats.daysLogged,
      lastLogged: stats.lastLogged,
    })
    .from(exercise)
    .leftJoin(stats, eq(stats.exerciseId, exercise.id))
    .where(eq(exercise.userId, userId))
    // name_key is lower(trimmed, spaces collapsed): A–Z ignoring case.
    .orderBy(asc(exercise.nameKey), asc(exercise.id));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    perDumbbell: r.perDumbbell,
    muscle: r.muscle,
    subgroup: r.subgroup,
    daysLogged: r.daysLogged == null ? 0 : Number(r.daysLogged),
    lastLogged: r.lastLogged == null ? null : String(r.lastLogged),
    archived: r.archivedAt != null,
  }));
}
