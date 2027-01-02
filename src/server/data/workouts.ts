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
import {
  clampEnd as clampEndMs,
  MAX_WORKOUT_MS,
  normalisePauses as clipPauses,
} from '@/modules/workouts/local';
import { cursorOf, type WorkoutCursor, type WorkoutInput } from '@/modules/workouts/schema';
import { workoutTitle } from '@/modules/workouts/titles';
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
import { getGrants, healthPoints, isExpired } from './insights';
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
export const WORKOUTS_PAGE = 20;

// ---- Writes (inside the mutation's transaction)

const clampEnd = (startedAt: Date, endedAt: Date) =>
  new Date(clampEndMs(startedAt.getTime(), endedAt.getTime()));

const normalisePauses = (pauses: readonly Pause[], startedAt: Date, endedAt: Date | null) =>
  clipPauses(pauses, startedAt.getTime(), endedAt?.getTime() ?? null);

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
  const { id, kind, name } = input;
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
    // Left out by an older app: undefined, so an update keeps the stored name.
    name,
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
  if (kind === 'weights' && input.splitDayId !== undefined) {
    await setSplitDay(q, userId, { id, date: values.date }, input.splitDayId);
  }

  // Its stored heart rate covers the old times: emptied, so the next sync reads it again. The row
  // stays, not complete: that is what asks for it however long ago the activity ended.
  if (
    old &&
    !(
      sameStart &&
      old.endedAt?.getTime() === endedAt?.getTime() &&
      samePauses(old.pauses, values.pauses)
    )
  ) {
    await q
      .update(workoutHeart)
      .set({ avgBpm: null, maxBpm: null, caloriesKcal: null, series: [], complete: false })
      .where(and(eq(workoutHeart.workoutId, id), eq(workoutHeart.userId, userId)));
  }
  return null;
}

/**
 * The split day a rename makes the workout's date count as (null: none). Apart from `day.choose`,
 * whose trained-day lock is there to stop a stray tap; this one is asked for by name. Nothing
 * happens when the day is not one of the user's training days (the rename itself stands), or when
 * another session of the date still takes its name from the split.
 */
async function setSplitDay(
  q: Q,
  userId: string,
  w: { id: string; date: string },
  splitDayId: string | null,
): Promise<void> {
  if (splitDayId !== null) {
    const [day] = await q
      .select({ id: splitDay.id })
      .from(splitDay)
      .where(
        and(eq(splitDay.id, splitDayId), eq(splitDay.userId, userId), eq(splitDay.isRest, false)),
      );
    if (!day) return;
  }
  const [other] = await q
    .select({ id: workout.id })
    .from(workout)
    .where(
      and(
        eq(workout.userId, userId),
        eq(workout.date, w.date),
        eq(workout.kind, 'weights'),
        isNull(workout.name),
        ne(workout.id, w.id),
      ),
    )
    .limit(1);
  if (other) return;
  await q
    .insert(workoutDay)
    .values({ userId, date: w.date, splitDayId })
    .onConflictDoUpdate({ target: [workoutDay.userId, workoutDay.date], set: { splitDayId } });
}

/** Deletes the user's workout and, by cascade, its heart rate. Sets stay; missing is fine. */
export async function deleteWorkout(q: Q, userId: string, id: string): Promise<void> {
  await q.delete(workout).where(and(eq(workout.id, id), eq(workout.userId, userId)));
}

// ---- Reads

const workoutColumns = {
  id: workout.id,
  kind: workout.kind,
  name: workout.name,
  date: workout.date,
  startedAt: workout.startedAt,
  endedAt: workout.endedAt,
  pauses: workout.pauses,
};

type Stored = {
  id: string;
  kind: WorkoutKind;
  name: string | null;
  date: string;
  startedAt: Date;
  endedAt: Date | null;
  pauses: Pause[];
};

const toWorkoutDto = (w: Stored): WorkoutDto => ({
  id: w.id,
  kind: w.kind,
  name: w.name,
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
const dayNameSql = sql<
  string | null
>`case when ${splitDay.isRest} then null else ${splitDay.name} end`;

/** workoutTitle without the kind's own name, in small letters: sessions called the same compare. */
const titleKeySql = sql`lower(coalesce(${workout.name},
  case when ${workout.kind} = 'weights' then ${dayNameSql} end))`;

const rowColumns = {
  ...workoutColumns,
  dayName: dayNameSql,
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

type Totals = Required<Pick<WorkoutRow, 'sets' | 'totalG' | 'prs' | 'muscles'>>;

/** Per workout id, what its sets add up to (started_at <= logged_at <= ended_at, own sets). */
async function totalsOf(userId: string, ids: string[]): Promise<Map<string, Totals>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: workout.id,
      muscle: exercise.muscle,
      sets: sql<number>`count(*)`.mapWith(Number),
      // bigint: reps times grams of a long session can pass an integer's range
      totalG: sql<number>`sum(case when ${exercise.kind} = 'weights'
        then ${liftSet.weightG}::bigint * ${liftSet.reps}
          * case when ${exercise.perDumbbell} then 2 else 1 end
        else 0 end)`.mapWith(Number),
      prs: sql<number>`count(${liftSet.prKind}) filter (where not ${liftSet.firstLog})`.mapWith(
        Number,
      ),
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
    .groupBy(workout.id, exercise.muscle);
  const out = new Map<string, Totals>();
  for (const r of rows) {
    const t = out.get(r.id) ?? { sets: 0, totalG: 0, prs: 0, muscles: {} };
    t.sets += r.sets;
    t.totalG += r.totalG;
    t.prs += r.prs;
    t.muscles[r.muscle ?? 'none'] = r.sets;
    out.set(r.id, t);
  }
  return out;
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
  const t = totals.get(w.id) ?? { sets: 0, totalG: 0, prs: 0, muscles: {} };
  return {
    ...toWorkoutDto(w),
    title: workoutTitle(w, w.dayName),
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

  const [[prev], setRows, [heart], grants, expired, health] = await Promise.all([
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
          // As sameTitle compares (local.ts previousOf); null: both go by the kind's own name.
          sql`${titleKeySql} is not distinct from lower(${
            w.name ?? (w.kind === 'weights' ? w.dayName : null)
          }::text)`,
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
      .select({
        caloriesKcal: workoutHeart.caloriesKcal,
        series: workoutHeart.series,
        complete: workoutHeart.complete,
      })
      .from(workoutHeart)
      .where(and(eq(workoutHeart.workoutId, id), eq(workoutHeart.userId, userId))),
    getGrants(userId),
    isExpired(userId),
    // As on Today: the 31 dates ending the workout's; the grants decide which values count.
    healthPoints(userId, { sleep: true, heart: true }, addDays(w.date, -30), w.date),
  ]);

  const exerciseIds = [...new Set(setRows.map((s) => s.exerciseId))];
  const [totals, exerciseRows, history, bestRows] = await Promise.all([
    totalsOf(userId, prev ? [w.id, prev.id] : [w.id]),
    exerciseIds.length
      ? db
          .select(exerciseColumns)
          .from(exercise)
          .where(and(eq(exercise.userId, userId), inArray(exercise.id, exerciseIds)))
          .orderBy(asc(exercise.nameKey))
      : [],
    exerciseHistory(db, userId, w.date, exerciseIds),
    // Over every date, so "next, try" on an old summary still beats what came after it.
    exerciseIds.length
      ? db
          .select({
            exerciseId: liftSet.exerciseId,
            reps: liftSet.reps,
            best: sql<number>`max(${liftSet.weightG})`.mapWith(Number),
          })
          .from(liftSet)
          .where(and(eq(liftSet.userId, userId), inArray(liftSet.exerciseId, exerciseIds)))
          .groupBy(liftSet.exerciseId, liftSet.reps)
      : [],
  ]);
  const bests: Record<string, Record<number, number>> = {};
  for (const r of bestRows) (bests[r.exerciseId] ??= {})[r.reps] = r.best;

  return {
    workout: toRow(w, totals, now),
    previous: prev ? toRow(prev, totals, now) : null,
    ready: grants && (grants.sleep || grants.heart) ? computeReady(health, w.date, grants) : null,
    sets: setRows.map(toSetDto),
    exercises: exerciseRows.map((e) => toExerciseDto(e, history)),
    bests,
    heart: toHeart(w, heart ?? null, { granted: grants?.heart ?? null, expired }, now),
  };
}

function toHeart(
  w: Joined & { maxBpm: number | null },
  stored: { caloriesKcal: number | null; series: (number | null)[]; complete: boolean } | null,
  google: { granted: boolean | null; expired: boolean },
  now: Date,
): WorkoutHeart {
  const state = heartState({
    heartGranted: google.granted,
    expired: google.expired,
    workout: toWorkoutDto(w),
    readings: stored && { avg: w.avgBpm, series: stored.series, complete: stored.complete },
    now,
  });
  const read = state === 'full' || state === 'sparse';
  return {
    state,
    avg: read ? w.avgBpm : null,
    max: read ? w.maxBpm : null,
    caloriesKcal: google.granted ? (stored?.caloriesKcal ?? null) : null,
    stepS: HEART_STEP_S,
    series: state === 'full' ? stored!.series : [],
  };
}
