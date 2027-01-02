import { and, asc, desc, eq, exists, inArray, isNotNull, lt, lte, sql } from 'drizzle-orm';
import { computePrs } from '@/modules/lifts/pr';
import type { ExerciseDto, SetDto } from '@/modules/today/types';
import { dayToRecord } from '@/modules/today/next-up';
import { db } from '../db';
import { exercise, liftSet, splitDay, workoutDay } from '../db/schema';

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

export const exerciseColumns = {
  id: exercise.id,
  name: exercise.name,
  kind: exercise.kind,
  perDumbbell: exercise.perDumbbell,
  muscle: exercise.muscle,
  subgroup: exercise.subgroup,
  catalogKey: exercise.catalogKey,
  archivedAt: exercise.archivedAt,
};

type ExerciseRow = Omit<ExerciseDto, 'lastSession' | 'bestByReps' | 'bestE1rmG' | 'archived'> & {
  archivedAt: Date | null;
};

export type ExerciseHistory = {
  lastSession: Map<string, NonNullable<ExerciseDto['lastSession']>>;
  bestByReps: Map<string, Record<number, number>>;
  bestE1rmG: Map<string, number | null>;
};

/**
 * What an ExerciseDto says about the past of each of the user's exercises (or of `ids` only):
 * the last session before `date`, and the bests up to and including it.
 */
export async function exerciseHistory(
  q: Q,
  userId: string,
  date: string,
  ids?: readonly string[],
): Promise<ExerciseHistory> {
  const out: ExerciseHistory = {
    lastSession: new Map(),
    bestByReps: new Map(),
    bestE1rmG: new Map(),
  };
  if (ids?.length === 0) return out;
  const mine = and(
    eq(liftSet.userId, userId),
    ids ? inArray(liftSet.exerciseId, [...ids]) : undefined,
  );
  const lastDates = q
    .select({
      exerciseId: liftSet.exerciseId,
      lastDate: sql<string>`max(${liftSet.date})`.as('last_date'),
    })
    .from(liftSet)
    .where(and(mine, lt(liftSet.date, date)))
    .groupBy(liftSet.exerciseId)
    .as('ld');

  const [bestRows, e1rmRows, lastSessionRows] = await Promise.all([
    q
      .select({
        exerciseId: liftSet.exerciseId,
        reps: liftSet.reps,
        best: sql<number>`max(${liftSet.weightG})`.mapWith(Number),
      })
      .from(liftSet)
      .where(and(mine, lte(liftSet.date, date)))
      .groupBy(liftSet.exerciseId, liftSet.reps),
    q
      .select({
        exerciseId: liftSet.exerciseId,
        best: sql<number | null>`max(${liftSet.e1rmG})`,
      })
      .from(liftSet)
      .where(and(mine, lte(liftSet.date, date)))
      .groupBy(liftSet.exerciseId),
    q
      .select(setColumns)
      .from(liftSet)
      .innerJoin(
        lastDates,
        and(eq(liftSet.exerciseId, lastDates.exerciseId), eq(liftSet.date, lastDates.lastDate)),
      )
      .where(eq(liftSet.userId, userId))
      .orderBy(asc(liftSet.loggedAt), asc(liftSet.id)),
  ]);

  for (const r of bestRows) {
    const m = out.bestByReps.get(r.exerciseId) ?? {};
    m[r.reps] = r.best;
    out.bestByReps.set(r.exerciseId, m);
  }
  for (const r of e1rmRows) {
    out.bestE1rmG.set(r.exerciseId, r.best == null ? null : Number(r.best));
  }
  for (const r of lastSessionRows) {
    const s = toSetDto(r);
    const entry = out.lastSession.get(s.exerciseId) ?? { date: s.date, sets: [] };
    entry.sets.push(s);
    out.lastSession.set(s.exerciseId, entry);
  }
  return out;
}

export function toExerciseDto(e: ExerciseRow, history: ExerciseHistory): ExerciseDto {
  const { archivedAt, ...rest } = e;
  return {
    ...rest,
    lastSession: history.lastSession.get(e.id) ?? null,
    bestByReps: history.bestByReps.get(e.id) ?? {},
    bestE1rmG: history.bestE1rmG.get(e.id) ?? null,
    archived: archivedAt != null,
  };
}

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

/** Per split day, the latest gym day on or before `date` it was done, and the one before that. */
export async function lastTrainedByDay(
  q: Q,
  userId: string,
  date: string,
): Promise<Map<string, { last: string; before: string | null }>> {
  const newest = sql`array_agg(${workoutDay.date}::text order by ${workoutDay.date} desc)`;
  const rows = await q
    .select({
      splitDayId: workoutDay.splitDayId,
      last: sql<string>`(${newest})[1]`,
      before: sql<string | null>`(${newest})[2]`,
    })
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
  return new Map(rows.map(({ splitDayId, ...r }) => [splitDayId!, r]));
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
