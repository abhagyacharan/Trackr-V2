import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';
import { computeReady } from '@/modules/insights/ready';
import type { SyncError } from '@/modules/sync/schema';
import { addDays, isAcceptedDate, todayIn } from '@/modules/today/dates';
import { HEART_STEP_S, heartState } from '@/modules/workouts/heart-state';
import { cursorOf, type WorkoutCursor, type WorkoutInput } from '@/modules/workouts/schema';
import type {
  Pause,
  WorkoutDto,
  WorkoutHeart,
  WorkoutKind,
  WorkoutPage,
  WorkoutRow,
  WorkoutSummary,
} from '@/modules/workouts/types';
import { db } from '../db';
import { exercise, liftSet, splitDay, workout, workoutDay, workoutHeart } from '../db/schema';
import { getGrants, healthPoints } from './insights';
import {
  exerciseColumns,
  exerciseHistory,
  setColumns,
  toExerciseDto,
  toSetDto,
  type Q,
} from './lifts';

// M8 workouts (spec m8-workouts): the sync mutations, the running one, the list and the summary.
// Every function takes the signed-in `userId` and filters by it. Never log a heart rate.

/** A start may be this far ahead of the server's clock. */
const START_SLACK_MS = 5 * 60_000;
/** A finish is capped here, never refused. */
export const MAX_WORKOUT_MS = 24 * 3_600_000;
export const WORKOUTS_PAGE = 20;

const TITLES: Record<WorkoutKind, string> = {
  weights: 'Weight training',
  running: 'Running',
  walking: 'Walking',
  cycling: 'Cycling',
  swimming: 'Swimming',
  badminton: 'Badminton',
  other: 'Other activity',
};

// ---- Writes (inside the mutation's transaction)

/** An end the table accepts: after the start, at most 24 hours later. */
function clampEnd(startedAt: Date, endedAt: Date): Date {
  const start = startedAt.getTime();
  return new Date(Math.min(Math.max(endedAt.getTime(), start + 1), start + MAX_WORKOUT_MS));
}

/**
 * Pauses as stored (ISO in UTC): clipped to the workout, empty ones dropped, an open one closed
 * at the finish. They come in order and do not overlap (WorkoutInput checks it).
 */
function normalisePauses(pauses: readonly Pause[], startedAt: Date, endedAt: Date | null): Pause[] {
  const start = startedAt.getTime();
  const end = endedAt?.getTime() ?? Infinity;
  const out: Pause[] = [];
  for (const p of pauses) {
    const from = Math.max(Date.parse(p.from), start);
    const to = Math.min(p.to === null ? Infinity : Date.parse(p.to), end);
    if (to <= from) continue;
    out.push({
      from: new Date(from).toISOString(),
      to: to === Infinity ? null : new Date(to).toISOString(),
    });
  }
  return out;
}

const samePauses = (a: readonly Pause[], b: readonly Pause[]) =>
  a.length === b.length && a.every((p, i) => p.from === b[i].from && p.to === b[i].to);

/**
 * Where a workout ends when one that started later takes over: its last own set before that one
 * started, else that start (at most 24 hours in, and never before its own start).
 */
async function endBefore(q: Q, userId: string, startedAt: Date, newerStart: Date): Promise<Date> {
  const [last] = await q
    .select({ loggedAt: liftSet.loggedAt })
    .from(liftSet)
    .where(
      and(
        eq(liftSet.userId, userId),
        gt(liftSet.loggedAt, startedAt),
        lt(liftSet.loggedAt, newerStart),
        lte(liftSet.loggedAt, new Date(startedAt.getTime() + MAX_WORKOUT_MS)),
      ),
    )
    .orderBy(desc(liftSet.loggedAt))
    .limit(1);
  return clampEnd(startedAt, last?.loggedAt ?? newerStart);
}

/**
 * Stores a workout's whole state (workout.upsert). Idempotent. Never refused because another one
 * runs: the one started last keeps running (the greater id when both started at the same moment)
 * and the other ends (endBefore), whichever reached the server first. Returns why it was refused,
 * or null; the caller rolls back on an error.
 */
export async function upsertWorkout(
  q: Q,
  userId: string,
  input: WorkoutInput,
  timeZone: string,
  now: Date,
): Promise<SyncError | null> {
  const { id, kind } = input;
  const startedAt = new Date(input.startedAt);
  if (startedAt.getTime() > now.getTime() + START_SLACK_MS) return 'invalid_date';
  const startDate = todayIn(timeZone, startedAt);
  if (!isAcceptedDate(startDate, timeZone, now)) return 'invalid_date';

  // One workout write at a time per user (until the transaction ends), so two starts at the same
  // moment see each other instead of both hitting the one-running index.
  await q.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`trackr:workout:${userId}`}, 0))`,
  );

  const [old] = await q
    .select({
      date: workout.date,
      startedAt: workout.startedAt,
      endedAt: workout.endedAt,
      pauses: workout.pauses,
    })
    .from(workout)
    .where(and(eq(workout.id, id), eq(workout.userId, userId)));

  let endedAt = input.endedAt === null ? null : clampEnd(startedAt, new Date(input.endedAt));
  if (endedAt === null) {
    const [other] = await q
      .select({ id: workout.id, startedAt: workout.startedAt, pauses: workout.pauses })
      .from(workout)
      .where(and(eq(workout.userId, userId), isNull(workout.endedAt), ne(workout.id, id)));
    if (other) {
      const diff = startedAt.getTime() - other.startedAt.getTime();
      if (diff > 0 || (diff === 0 && id > other.id)) {
        const otherEnd = await endBefore(q, userId, other.startedAt, startedAt);
        await q
          .update(workout)
          .set({
            endedAt: otherEnd,
            pauses: normalisePauses(other.pauses, other.startedAt, otherEnd),
          })
          .where(and(eq(workout.id, other.id), eq(workout.userId, userId)));
      } else {
        endedAt = await endBefore(q, userId, startedAt, other.startedAt);
      }
    }
  }

  const sameStart = old?.startedAt.getTime() === startedAt.getTime();
  const values = {
    kind,
    // Floating: a later change of time zone does not move a workout already stored.
    date: old && sameStart ? old.date : startDate,
    startedAt,
    endedAt,
    pauses: normalisePauses(input.pauses, startedAt, endedAt),
  };
  // Updates only the user's own row: someone else's id returns nothing.
  const written = await q
    .insert(workout)
    .values({ id, userId, ...values })
    .onConflictDoUpdate({
      target: workout.id,
      set: values,
      setWhere: eq(workout.userId, userId),
    })
    .returning({ id: workout.id });
  if (written.length === 0) return 'not_found';

  // Its stored heart rate covers the old times: gone, so the next sync reads it again.
  if (
    old &&
    !(
      sameStart &&
      old.endedAt?.getTime() === endedAt?.getTime() &&
      samePauses(old.pauses, values.pauses)
    )
  ) {
    await q
      .delete(workoutHeart)
      .where(and(eq(workoutHeart.workoutId, id), eq(workoutHeart.userId, userId)));
  }
  return null;
}

/** Deletes the user's workout and, by cascade, its heart rate. Sets stay; missing is fine. */
export async function deleteWorkout(q: Q, userId: string, id: string): Promise<void> {
  await q.delete(workout).where(and(eq(workout.id, id), eq(workout.userId, userId)));
}

// ---- Reads

const workoutColumns = {
  id: workout.id,
  kind: workout.kind,
  date: workout.date,
  startedAt: workout.startedAt,
  endedAt: workout.endedAt,
  pauses: workout.pauses,
};

type Stored = {
  id: string;
  kind: WorkoutKind;
  date: string;
  startedAt: Date;
  endedAt: Date | null;
  pauses: Pause[];
};

const toWorkoutDto = (w: Stored): WorkoutDto => ({
  id: w.id,
  kind: w.kind,
  date: w.date,
  startedAt: w.startedAt.toISOString(),
  endedAt: w.endedAt?.toISOString() ?? null,
  pauses: w.pauses.map(({ from, to }) => ({ from, to })),
});

/** The user's running workout, whatever its date. */
export async function getRunningWorkout(userId: string): Promise<WorkoutDto | null> {
  const [row] = await db
    .select(workoutColumns)
    .from(workout)
    .where(and(eq(workout.userId, userId), isNull(workout.endedAt)))
    .limit(1);
  return row ? toWorkoutDto(row) : null;
}

/** The split day recorded for the workout's date; a Rest day names nothing that was trained. */
const dayIdSql = sql<string | null>`case when ${splitDay.isRest} then null else ${splitDay.id} end`;

const rowColumns = {
  ...workoutColumns,
  splitDayId: dayIdSql,
  dayName: sql<string | null>`case when ${splitDay.isRest} then null else ${splitDay.name} end`,
  avgBpm: workoutHeart.avgBpm,
  maxBpm: workoutHeart.maxBpm,
};

type Joined = Stored & { dayName: string | null; avgBpm: number | null };

const selectRows = () =>
  db
    .select(rowColumns)
    .from(workout)
    .leftJoin(
      workoutDay,
      and(eq(workoutDay.userId, workout.userId), eq(workoutDay.date, workout.date)),
    )
    .leftJoin(
      splitDay,
      and(eq(splitDay.id, workoutDay.splitDayId), eq(splitDay.userId, workoutDay.userId)),
    )
    .leftJoin(
      workoutHeart,
      and(eq(workoutHeart.workoutId, workout.id), eq(workoutHeart.userId, workout.userId)),
    )
    .$dynamic();

type Totals = { sets: number; totalG: number; prs: number };

/** Per workout id, what its sets add up to (started_at <= logged_at <= ended_at, own sets). */
async function totalsOf(userId: string, ids: string[]): Promise<Map<string, Totals>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: workout.id,
      sets: sql<number>`count(*)`.mapWith(Number),
      // bigint: reps times grams of a long session can pass an integer's range
      totalG: sql<number>`sum(case when ${exercise.kind} = 'weights'
        then ${liftSet.weightG}::bigint * ${liftSet.reps}
          * case when ${exercise.perDumbbell} then 2 else 1 end
        else 0 end)`.mapWith(Number),
      prs: sql<number>`count(${liftSet.prKind})`.mapWith(Number),
    })
    .from(workout)
    .innerJoin(
      liftSet,
      and(
        eq(liftSet.userId, workout.userId),
        gte(liftSet.loggedAt, workout.startedAt),
        or(isNull(workout.endedAt), lte(liftSet.loggedAt, workout.endedAt)),
      ),
    )
    .innerJoin(
      exercise,
      and(eq(exercise.id, liftSet.exerciseId), eq(exercise.userId, liftSet.userId)),
    )
    .where(and(eq(workout.userId, userId), inArray(workout.id, ids)))
    .groupBy(workout.id);
  return new Map(rows.map(({ id, ...t }) => [id, t]));
}

/** End (or now) minus start minus pauses. */
function activeMsOf(w: Stored, now: Date): number {
  const end = (w.endedAt ?? now).getTime();
  const paused = w.pauses.reduce(
    (ms, p) => ms + Math.max(0, (p.to === null ? end : Date.parse(p.to)) - Date.parse(p.from)),
    0,
  );
  return Math.max(0, end - w.startedAt.getTime() - paused);
}

function toRow(w: Joined, totals: Map<string, Totals>, now: Date): WorkoutRow {
  const t = totals.get(w.id) ?? { sets: 0, totalG: 0, prs: 0 };
  return {
    ...toWorkoutDto(w),
    title: (w.kind === 'weights' ? w.dayName : null) ?? TITLES[w.kind],
    activeMs: activeMsOf(w, now),
    ...t,
    avgBpm: w.avgBpm,
  };
}

/** 3e: the user's finished workouts, newest first, 20 a page. */
export async function listWorkouts(
  userId: string,
  before: WorkoutCursor | null = null,
  now: Date = new Date(),
): Promise<WorkoutPage> {
  const older = before
    ? or(
        lt(workout.startedAt, before.startedAt),
        before.id
          ? and(eq(workout.startedAt, before.startedAt), lt(workout.id, before.id))
          : undefined,
      )
    : undefined;
  const rows = await selectRows()
    .where(and(eq(workout.userId, userId), isNotNull(workout.endedAt), older))
    .orderBy(desc(workout.startedAt), desc(workout.id))
    .limit(WORKOUTS_PAGE + 1);
  const page = rows.slice(0, WORKOUTS_PAGE);
  const totals = await totalsOf(
    userId,
    page.map((w) => w.id),
  );
  const items = page.map((w) => toRow(w, totals, now));
  return { items, next: rows.length > WORKOUTS_PAGE ? cursorOf(items[items.length - 1]) : null };
}

/** 3d for one of the user's workouts; null when the id is malformed, missing or not theirs. */
export async function getWorkoutSummary(
  userId: string,
  id: string,
  now: Date = new Date(),
): Promise<WorkoutSummary | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [w] = await selectRows()
    .where(and(eq(workout.id, id), eq(workout.userId, userId)))
    .limit(1);
  if (!w) return null;

  const [[prev], setRows, [heart], grants, health] = await Promise.all([
    selectRows()
      .where(
        and(
          eq(workout.userId, userId),
          eq(workout.kind, w.kind),
          isNotNull(workout.endedAt),
          or(
            lt(workout.startedAt, w.startedAt),
            and(eq(workout.startedAt, w.startedAt), lt(workout.id, w.id)),
          ),
          w.kind === 'weights'
            ? sql`${dayIdSql} is not distinct from ${w.splitDayId}::uuid`
            : undefined,
        ),
      )
      .orderBy(desc(workout.startedAt), desc(workout.id))
      .limit(1),
    db
      .select(setColumns)
      .from(liftSet)
      .where(
        and(
          eq(liftSet.userId, userId),
          gte(liftSet.loggedAt, w.startedAt),
          w.endedAt ? lte(liftSet.loggedAt, w.endedAt) : undefined,
        ),
      )
      .orderBy(asc(liftSet.loggedAt), asc(liftSet.id)),
    db
      .select({ caloriesKcal: workoutHeart.caloriesKcal, series: workoutHeart.series })
      .from(workoutHeart)
      .where(and(eq(workoutHeart.workoutId, id), eq(workoutHeart.userId, userId))),
    getGrants(userId),
    // As on Today: the 31 dates ending the workout's; the grants decide which values count.
    healthPoints(userId, { sleep: true, heart: true }, addDays(w.date, -30), w.date),
  ]);

  const exerciseIds = [...new Set(setRows.map((s) => s.exerciseId))];
  const [totals, exerciseRows, history] = await Promise.all([
    totalsOf(userId, prev ? [w.id, prev.id] : [w.id]),
    exerciseIds.length
      ? db
          .select(exerciseColumns)
          .from(exercise)
          .where(and(eq(exercise.userId, userId), inArray(exercise.id, exerciseIds)))
          .orderBy(asc(exercise.nameKey))
      : [],
    exerciseHistory(db, userId, w.date, exerciseIds),
  ]);

  return {
    workout: toRow(w, totals, now),
    previous: prev ? toRow(prev, totals, now) : null,
    ready: grants && (grants.sleep || grants.heart) ? computeReady(health, w.date, grants) : null,
    sets: setRows.map(toSetDto),
    exercises: exerciseRows.map((e) => toExerciseDto(e, history)),
    heart: toHeart(w, heart ?? null, grants?.heart ?? null, now),
  };
}

function toHeart(
  w: Joined & { maxBpm: number | null },
  stored: { caloriesKcal: number | null; series: (number | null)[] } | null,
  heartGranted: boolean | null,
  now: Date,
): WorkoutHeart {
  const state = heartState({
    heartGranted,
    workout: toWorkoutDto(w),
    readings: stored && { avg: w.avgBpm, series: stored.series },
    now,
  });
  const read = state === 'full' || state === 'sparse';
  return {
    state,
    avg: read ? w.avgBpm : null,
    max: read ? w.maxBpm : null,
    caloriesKcal: heartGranted ? (stored?.caloriesKcal ?? null) : null,
    stepS: HEART_STEP_S,
    series: state === 'full' ? stored!.series : [],
  };
}
