import { and, asc, desc, eq, exists, isNotNull, lt, sql } from 'drizzle-orm';
import { computePrs } from '@/modules/lifts/pr';
import type { SetDto } from '@/modules/today/types';
import { dayToRecord } from '@/modules/today/next-up';
import { db } from '../db';
import { liftSet, splitDay, workoutDay } from '../db/schema';

// Shared reads and writes for sets, split days and workout days. Every function takes the
// signed-in `userId` and filters by it.

/** The app's db or a transaction inside it. */
export type Q = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

export const setColumns = {
  id: liftSet.id,
  exerciseId: liftSet.exerciseId,
  date: liftSet.date,
  weightG: liftSet.weightG,
  reps: liftSet.reps,
  prKind: liftSet.prKind,
  firstLog: liftSet.firstLog,
  loggedAt: liftSet.loggedAt,
};

type SetRow = {
  id: string;
  exerciseId: string;
  date: string;
  weightG: number;
  reps: number;
  prKind: SetDto['prKind'];
  firstLog: boolean;
  loggedAt: Date;
};

export const toSetDto = (r: SetRow): SetDto => ({ ...r, loggedAt: r.loggedAt.toISOString() });

/** The user's split days in rotation order. */
export function splitDaysOf(q: Q, userId: string) {
  return q
    .select({
      id: splitDay.id,
      name: splitDay.name,
      isRest: splitDay.isRest,
      position: splitDay.position,
    })
    .from(splitDay)
    .where(eq(splitDay.userId, userId))
    .orderBy(asc(splitDay.position), asc(splitDay.id));
}

/** A date with at least one of the user's sets: a gym day. */
const hasSets = (q: Q) =>
  exists(
    q
      .select({ one: sql`1` })
      .from(liftSet)
      .where(and(eq(liftSet.userId, workoutDay.userId), eq(liftSet.date, workoutDay.date))),
  );

/** The latest gym day before `date` that has a split day: what next up follows. */
export async function lastTrainingBefore(
  q: Q,
  userId: string,
  date: string,
): Promise<{ date: string; splitDayId: string } | null> {
  const [row] = await q
    .select({ date: workoutDay.date, splitDayId: workoutDay.splitDayId })
    .from(workoutDay)
    .where(
      and(
        eq(workoutDay.userId, userId),
        lt(workoutDay.date, date),
        isNotNull(workoutDay.splitDayId),
        hasSets(q),
      ),
    )
    .orderBy(desc(workoutDay.date))
    .limit(1);
  return row ? { date: row.date, splitDayId: row.splitDayId! } : null;
}

/** Per split day, the latest gym day on or before `date` it was done. */
export async function lastTrainedByDay(
  q: Q,
  userId: string,
  date: string,
): Promise<Map<string, string>> {
  const rows = await q
    .select({ splitDayId: workoutDay.splitDayId, last: sql<string>`max(${workoutDay.date})` })
    .from(workoutDay)
    .where(
      and(
        eq(workoutDay.userId, userId),
        sql`${workoutDay.date} <= ${date}`,
        isNotNull(workoutDay.splitDayId),
        hasSets(q),
      ),
    )
    .groupBy(workoutDay.splitDayId);
  return new Map(rows.map((r) => [r.splitDayId!, String(r.last)]));
}

/**
 * Makes sure the user has a workout_day row for `date`, never overwriting its split day.
 * A new row records the day being trained: next up for that date, or the Train anyway day
 * when next up is Rest (src/modules/today/next-up.ts dayToRecord). Without it the rotation
 * would never move on unless the client chose a day first.
 */
export async function ensureWorkoutDay(q: Q, userId: string, date: string): Promise<void> {
  const [existing] = await q
    .select({ date: workoutDay.date })
    .from(workoutDay)
    .where(and(eq(workoutDay.userId, userId), eq(workoutDay.date, date)))
    .limit(1);
  if (existing) return;
  const [days, last] = await Promise.all([
    splitDaysOf(q, userId),
    lastTrainingBefore(q, userId, date),
  ]);
  const splitDayId = dayToRecord({ date, days, last });
  await q.insert(workoutDay).values({ userId, date, splitDayId }).onConflictDoNothing();
}

/**
 * Recomputes and stores pr_kind, first_log and e1rm_g for every set of one of the user's
 * exercises (src/modules/lifts/pr.ts). Only rows whose flags change are written.
 */
export async function recomputePrs(q: Q, userId: string, exerciseId: string): Promise<void> {
  const rows = await q
    .select({
      id: liftSet.id,
      date: liftSet.date,
      loggedAt: liftSet.loggedAt,
      weightG: liftSet.weightG,
      reps: liftSet.reps,
      prKind: liftSet.prKind,
      firstLog: liftSet.firstLog,
      e1rmG: liftSet.e1rmG,
    })
    .from(liftSet)
    .where(and(eq(liftSet.userId, userId), eq(liftSet.exerciseId, exerciseId)));
  const before = new Map(rows.map((r) => [r.id, r]));
  const changed = computePrs(rows).filter((r) => {
    const b = before.get(r.id)!;
    return b.prKind !== r.prKind || b.firstLog !== r.firstLog || b.e1rmG !== r.e1rmG;
  });
  if (changed.length === 0) return;
  const values = JSON.stringify(
    changed.map((r) => ({ id: r.id, pr_kind: r.prKind, first_log: r.firstLog, e1rm_g: r.e1rmG })),
  );
  await q.execute(sql`
    update ${liftSet} set
      pr_kind = v.pr_kind,
      first_log = v.first_log,
      e1rm_g = v.e1rm_g
    from jsonb_to_recordset(${values}::jsonb)
      as v(id uuid, pr_kind text, first_log boolean, e1rm_g integer)
    where ${liftSet.id} = v.id and ${liftSet.userId} = ${userId}
  `);
}
