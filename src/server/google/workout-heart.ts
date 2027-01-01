import { and, asc, desc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import {
  HealthParseError,
  parseActiveCalories,
  parseHeartRate,
  type HeartReading,
} from '@/modules/activity/health';
import { HEART_READ_DAYS, HEART_STEP_S, HEART_WAIT_MS } from '@/modules/workouts/heart-state';
import type { Pause, WorkoutKind } from '@/modules/workouts/types';
import { db } from '../db';
import { workout, workoutHeart } from '../db/schema';
import type { Q } from '../data/lifts';
import {
  GoogleError,
  isTransient,
  readActiveCalories,
  readHeartRate,
  type GoogleErrorCode,
} from './health-client';

// M8: the heart rate of finished workouts (spec m8-workouts "Rules fixed for the build"), read
// from Google after the daily sync and kept as one value per 15 seconds. Never log a reading.

const STEP_MS = HEART_STEP_S * 1000;
/** Readings this close to the end mean the watch has synced the whole workout. */
const LAST_MINUTE_MS = 60_000;
/** The most workouts read in one sync; the rest wait for the next. */
export const HEART_WORKOUTS_PER_SYNC = 10;
/** No further workout is started after this long, so a sync stays well inside its claim. */
const RUN_BUDGET_MS = 30_000;

// ---- Readings → one value per step (pure)

export type HeartResult = {
  avgBpm: number | null;
  maxBpm: number | null;
  /** One value per 15 s from the start; null for a step without a reading. */
  series: (number | null)[];
  hasReadings: boolean;
  /** A reading falls in the workout's last minute. */
  reachesEnd: boolean;
};

/**
 * Collects a finished workout's readings, in any order and page by page, and reduces them.
 * Readings outside [start, end) are ignored. The average is the mean of the steps, so a moment
 * with denser readings does not count for more; steps wholly inside pauses are left out of it, and
 * readings inside pauses out of the maximum. Both stay in the series.
 */
export function heartCollector(w: { startedAt: Date; endedAt: Date; pauses: readonly Pause[] }): {
  add: (readings: readonly HeartReading[]) => void;
  result: () => HeartResult;
} {
  const start = w.startedAt.getTime();
  const end = w.endedAt.getTime();
  const pauses = w.pauses.map((p) => ({
    from: Date.parse(p.from),
    to: p.to === null ? end : Date.parse(p.to),
  }));
  const steps = Math.max(0, Math.ceil((end - start) / STEP_MS));
  const sums = new Float64Array(steps);
  const counts = new Uint32Array(steps);
  let max: number | null = null;
  let last = -Infinity;

  /** As heartCoverage (heart-state.ts) leaves steps out of the share. */
  const whollyPaused = (i: number) => {
    const from = start + i * STEP_MS;
    const to = Math.min(from + STEP_MS, end);
    const paused = pauses.reduce(
      (ms, p) => ms + Math.max(0, Math.min(p.to, to) - Math.max(p.from, from)),
      0,
    );
    return paused >= to - from;
  };

  return {
    add(readings) {
      for (const { at, bpm } of readings) {
        if (at < start || at >= end) continue;
        const i = Math.floor((at - start) / STEP_MS);
        sums[i] += bpm;
        counts[i] += 1;
        last = Math.max(last, at);
        if (!pauses.some((p) => at >= p.from && at < p.to)) max = Math.max(max ?? 0, bpm);
      }
    },
    result() {
      const series = Array.from(sums, (sum, i) => (counts[i] ? Math.round(sum / counts[i]) : null));
      const counted = series.filter((v, i): v is number => v !== null && !whollyPaused(i));
      return {
        avgBpm: counted.length
          ? Math.round(counted.reduce((a, b) => a + b, 0) / counted.length)
          : null,
        maxBpm: max === null ? null : Math.round(max),
        series,
        hasReadings: last > -Infinity,
        reachesEnd: last >= end - LAST_MINUTE_MS,
      };
    },
  };
}

// ---- The sync

type Target = { id: string; kind: WorkoutKind; startedAt: Date; endedAt: Date; pauses: Pause[] };

/**
 * The user's finished workouts to read: those that ended in the last 3 days, oldest first, then
 * older ones whose stored reading is not complete (their times were changed).
 */
async function workoutsToRead(userId: string, now: Date): Promise<Target[]> {
  const recent = gt(workout.endedAt, new Date(now.getTime() - HEART_READ_DAYS * 86_400_000));
  const rows = await db
    .select({
      id: workout.id,
      kind: workout.kind,
      startedAt: workout.startedAt,
      endedAt: workout.endedAt,
      pauses: workout.pauses,
    })
    .from(workout)
    .leftJoin(
      workoutHeart,
      and(eq(workoutHeart.workoutId, workout.id), eq(workoutHeart.userId, workout.userId)),
    )
    .where(
      and(
        eq(workout.userId, userId),
        lte(workout.endedAt, now),
        or(and(recent, isNull(workoutHeart.workoutId)), eq(workoutHeart.complete, false)),
      ),
    )
    .orderBy(desc(sql`${recent}`), asc(workout.startedAt), asc(workout.id))
    .limit(HEART_WORKOUTS_PER_SYNC);
  return rows.flatMap((r) => (r.endedAt ? [{ ...r, endedAt: r.endedAt }] : []));
}

/**
 * Active calories for the workout, or null when Google has none. `retry`: it could not answer
 * now, so the workout is asked again at the next sync. Never throws for a Google failure: the
 * heart rate already read is kept.
 */
async function caloriesOf(
  accessToken: string,
  w: Target,
): Promise<{ kcal: number | null; retry: boolean }> {
  // The card shows calories for a run or a ride, not for lifting (spec "Summary").
  if (w.kind === 'weights') return { kcal: null, retry: false };
  try {
    const json = await readActiveCalories(
      accessToken,
      w.startedAt.toISOString(),
      w.endedAt.toISOString(),
    );
    return { kcal: parseActiveCalories(json), retry: false };
  } catch (err) {
    const code = codeOf(err);
    if (code === null) throw err;
    logFailure('calories', code);
    return {
      kcal: null,
      retry: code === 'unauthorized' || (isTransient(code) && code !== 'parse'),
    };
  }
}

/** A Google failure's code; null for anything else. */
function codeOf(err: unknown): GoogleErrorCode | null {
  if (err instanceof GoogleError) return err.code;
  return err instanceof HealthParseError ? 'parse' : null;
}

/** As the daily sync: a passing failure (429, 5xx, no answer) is not worth a line. */
function logFailure(what: 'heart' | 'calories', code: GoogleErrorCode) {
  if (code === 'parse' || !isTransient(code)) {
    console.warn(`[fitbit] workout ${what} read failed (${code})`);
  }
}

/** Both as the database gives them, so equal pauses are equal text. */
const sameTimes = (a: Target, b: Omit<Target, 'endedAt'> & { endedAt: Date | null }) =>
  a.startedAt.getTime() === b.startedAt.getTime() &&
  a.endedAt.getTime() === b.endedAt?.getTime() &&
  JSON.stringify(a.pauses) === JSON.stringify(b.pauses);

/**
 * Stores what was read for `w`. False when the grant is gone (nothing is written and the run ends).
 * Nothing is written either when the workout was deleted or its times changed since it was read:
 * the next sync reads it for the new times. The locks are taken connection first, then workout,
 * and held to the end, so a disconnect or an edit waits and then deletes what this wrote.
 */
async function store(
  run: HeartRun,
  w: Target,
  values: Omit<typeof workoutHeart.$inferInsert, 'workoutId' | 'userId'>,
): Promise<boolean> {
  const { userId } = run;
  return db.transaction(async (tx) => {
    if (!(await run.lockHeartGrant(tx))) return false;
    const [still] = await tx
      .select({
        id: workout.id,
        kind: workout.kind,
        startedAt: workout.startedAt,
        endedAt: workout.endedAt,
        pauses: workout.pauses,
      })
      .from(workout)
      .where(and(eq(workout.id, w.id), eq(workout.userId, userId)))
      .for('update');
    if (!still || !sameTimes(w, still)) return true;
    await tx
      .insert(workoutHeart)
      .values({ workoutId: w.id, userId, ...values })
      .onConflictDoUpdate({
        target: workoutHeart.workoutId,
        set: values,
        setWhere: eq(workoutHeart.userId, userId),
      });
    return true;
  });
}

export type HeartRun = {
  userId: string;
  accessToken: string;
  now: Date;
  /** Locks the connection this run reads with; false when it, or its heart scope, is gone. */
  lockHeartGrant: (tx: Q) => Promise<boolean>;
  /** Google says the heart scope was withdrawn: forgets it and deletes what came with it. */
  dropHeartScope: (tx: Q) => Promise<void>;
};

/**
 * Reads and stores the heart rate of the user's own recent workouts (workoutsToRead), called by
 * syncUser after the daily data is stored and only with the heart scope. A workout without readings
 * yet is left for the next sync until 48 hours have passed since its end; then it is complete as it
 * is. Without a workout to read there is no request. Never throws: a passing failure ends the run
 * and the next sync goes on from there, a response we cannot read skips that workout, and a
 * withdrawn scope is dropped as in the daily sync.
 */
export async function syncWorkoutHeart(run: HeartRun): Promise<void> {
  const { userId, accessToken, now } = run;
  const startedRun = Date.now();
  let skipped = 0;
  try {
    for (const w of await workoutsToRead(userId, now)) {
      if (Date.now() - startedRun > RUN_BUDGET_MS) break;
      const heart = heartCollector(w);
      try {
        const pages = readHeartRate(
          accessToken,
          w.startedAt.toISOString(),
          w.endedAt.toISOString(),
        );
        for await (const page of pages) heart.add(parseHeartRate(page, (n) => (skipped += n)));
      } catch (err) {
        const code = codeOf(err);
        if (code === null) throw err;
        if (code === 'permission_denied') {
          await db.transaction(run.dropHeartScope);
          break;
        }
        logFailure('heart', code);
        if (code === 'parse') continue;
        break;
      }

      const { hasReadings, reachesEnd, ...values } = heart.result();
      const waited = now.getTime() - w.endedAt.getTime() >= HEART_WAIT_MS;
      if (!hasReadings && !waited) continue;
      // Without a reading no watch was worn: there are no calories to ask for.
      const calories = hasReadings
        ? await caloriesOf(accessToken, w)
        : { kcal: null, retry: false };
      const stored = await store(run, w, {
        ...values,
        caloriesKcal: calories.kcal,
        complete: (reachesEnd || waited) && !calories.retry,
        syncedAt: now,
      });
      if (!stored) break;
    }
  } catch (err) {
    console.error('[fitbit] workout heart failed:', err instanceof Error ? err.name : 'unknown');
  }
  if (skipped > 0) console.warn(`[fitbit] workout heart: ${skipped} points skipped`);
}
