import { and, asc, eq, gte, isNull, lt, lte, min, notInArray, sql } from 'drizzle-orm';
import { grantsOf } from '@/modules/activity/scopes';
import type {
  ActivityDayDto,
  ActivityDayValues,
  ActivityDto,
  GoogleConnectionDto,
  HealthDayValues,
  HealthGrants,
} from '@/modules/activity/types';
import { READY_WINDOW_DAYS, computeReady } from '@/modules/insights/ready';
import { addDays, isIsoDate, todayIn } from '@/modules/today/dates';
import { db } from '../db';
import {
  activityDay,
  exercise,
  googleConnection,
  healthDay,
  liftSet,
  workoutHeart,
} from '../db/schema';
import { env, features } from '../env';
import type { Q } from './lifts';
import { getProfile } from './profile';

// Reads and writes for 3a, 4f and the Fitbit sync (specs m3-activity §1, m6-sleep-heart §2).
// Every function takes the signed-in `userId` and filters by it. Token columns are never
// selected here.

/** Days on 3a: 30 ending today. */
export const ACTIVITY_DAYS = 30;

/** Days with a value that make the 7-day average. */
const AVG_DAYS = 7;

const METRICS = ['steps', 'activeMinutes', 'caloriesKcal', 'distanceM'] as const;

const emptyValues = (): ActivityDayValues => ({
  steps: null,
  activeMinutes: null,
  caloriesKcal: null,
  distanceM: null,
});

const emptyHealth = (): HealthDayValues => ({
  sleepMin: null,
  inBedMin: null,
  deepMin: null,
  lightMin: null,
  remMin: null,
  awakeMin: null,
  sleepStart: null,
  sleepEnd: null,
  restingHr: null,
  hrvMs: null,
});

const NO_GRANTS: HealthGrants = { sleep: false, heart: false };

/** health_day's columns by scope group: withdrawing a scope nulls exactly its group. */
const HEALTH_GROUPS = {
  sleep: [
    'sleepMin',
    'inBedMin',
    'deepMin',
    'lightMin',
    'remMin',
    'awakeMin',
    'sleepStart',
    'sleepEnd',
  ],
  heart: ['restingHr', 'hrvMs'],
} as const satisfies Record<string, readonly (keyof HealthDayValues)[]>;

const HEALTH_KEYS: readonly (keyof HealthDayValues)[] = [
  ...HEALTH_GROUPS.sleep,
  ...HEALTH_GROUPS.heart,
];

/** Only the connection's status (the tab dot, on every tab page): one row, no day count. */
export async function getGoogleStatus(userId: string): Promise<GoogleConnectionDto['status']> {
  const [row] = await db
    .select({ status: googleConnection.status })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  return row?.status ?? 'none';
}

/**
 * The user's Google connection for 4f / 3a; status 'none' with nulls when there is none.
 * `syncedDays` counts the dates that have an activity_day or a health_day row; `grants` comes
 * from the stored scopes (both false without a connection).
 */
export async function getGoogleConnection(userId: string): Promise<GoogleConnectionDto> {
  const [[row], [days]] = await Promise.all([
    db
      .select({
        status: googleConnection.status,
        scopes: googleConnection.scopes,
        googleEmail: googleConnection.googleEmail,
        lastSyncedAt: googleConnection.lastSyncedAt,
        refreshExpiresAt: googleConnection.refreshExpiresAt,
        lastError: googleConnection.lastError,
      })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId))
      .limit(1),
    db.execute<{ count: number; first: string | null; last: string | null }>(sql`
      select count(*)::int as count, min(d)::text as first, max(d)::text as last from (
        select ${activityDay.date} as d from ${activityDay} where ${activityDay.userId} = ${userId}
        union
        select ${healthDay.date} as d from ${healthDay} where ${healthDay.userId} = ${userId}
      ) as days`),
  ]);
  const syncedDays = {
    count: days?.count ?? 0,
    first: days?.first ?? null,
    last: days?.last ?? null,
  };
  if (!row) {
    return {
      status: 'none',
      googleEmail: null,
      lastSyncedAt: null,
      accessEndsAt: null,
      lastError: null,
      syncedDays,
      grants: { ...NO_GRANTS },
    };
  }
  return {
    status: row.status,
    googleEmail: row.googleEmail,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    accessEndsAt: row.refreshExpiresAt?.toISOString() ?? null,
    lastError: row.lastError,
    syncedDays,
    grants: grantsOf(row.scopes),
  };
}

/** The rounded mean of the latest `AVG_DAYS` values of `metric` (days oldest first); null if none. */
function averageOf<K extends string>(
  days: readonly Partial<Record<K, number | string | null>>[],
  metric: K,
): number | null {
  const values: number[] = [];
  for (let i = days.length - 1; i >= 0 && values.length < AVG_DAYS; i--) {
    const v = days[i][metric];
    if (typeof v === 'number') values.push(v);
  }
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

/** Per metric, the rounded mean of the latest `AVG_DAYS` days (newest first) with a value. */
export function average7(days: readonly ActivityDayValues[]): ActivityDayValues {
  const out = emptyValues();
  for (const metric of METRICS) out[metric] = averageOf(days, metric);
  return out;
}

/** average7 plus sleep, resting heart rate and HRV, each over its own last 7 days with a value. */
export function average7Health(days: readonly ActivityDayDto[]): ActivityDto['avg7'] {
  return {
    ...average7(days),
    sleepMin: averageOf(days, 'sleepMin'),
    restingHr: averageOf(days, 'restingHr'),
    hrvMs: averageOf(days, 'hrvMs'),
  };
}

/**
 * 3a for the signed-in user: the 30 floating dates ending today in the profile's time zone,
 * oldest first, each with its synced values (null when none), whether it was a gym day (at
 * least one set) and the names of the lifts logged (in the order first logged that day).
 */
export async function getActivity(userId: string, now: Date = new Date()): Promise<ActivityDto> {
  const profile = await getProfile(userId);
  const today = todayIn(profile.timeZone, now);
  const from = addDays(today, -(ACTIVITY_DAYS - 1));

  const [connection, values, health, lifts] = await Promise.all([
    getGoogleConnection(userId),
    db
      .select({
        date: activityDay.date,
        steps: activityDay.steps,
        activeMinutes: activityDay.activeMinutes,
        caloriesKcal: activityDay.caloriesKcal,
        distanceM: activityDay.distanceM,
      })
      .from(activityDay)
      .where(
        and(
          eq(activityDay.userId, userId),
          gte(activityDay.date, from),
          lte(activityDay.date, today),
        ),
      ),
    db
      .select({
        date: healthDay.date,
        sleepMin: healthDay.sleepMin,
        inBedMin: healthDay.inBedMin,
        deepMin: healthDay.deepMin,
        lightMin: healthDay.lightMin,
        remMin: healthDay.remMin,
        awakeMin: healthDay.awakeMin,
        sleepStart: healthDay.sleepStart,
        sleepEnd: healthDay.sleepEnd,
        restingHr: healthDay.restingHr,
        hrvMs: healthDay.hrvMs,
      })
      .from(healthDay)
      .where(
        and(
          eq(healthDay.userId, userId),
          // Ready to train looks one day further back than the chart.
          gte(healthDay.date, addDays(today, -READY_WINDOW_DAYS)),
          lte(healthDay.date, today),
        ),
      ),
    db
      .select({ date: liftSet.date, name: exercise.name, first: min(liftSet.loggedAt) })
      .from(liftSet)
      .innerJoin(
        exercise,
        and(eq(exercise.id, liftSet.exerciseId), eq(exercise.userId, liftSet.userId)),
      )
      .where(and(eq(liftSet.userId, userId), gte(liftSet.date, from), lte(liftSet.date, today)))
      .groupBy(liftSet.date, exercise.id, exercise.name)
      .orderBy(asc(liftSet.date), asc(min(liftSet.loggedAt)), asc(exercise.name)),
  ]);

  const byDate = new Map(values.map(({ date, ...v }) => [date, v]));
  const healthByDate = new Map<string, HealthDayValues>(
    health.map(({ date, sleepStart, sleepEnd, ...v }) => [
      date,
      {
        ...v,
        sleepStart: sleepStart?.toISOString() ?? null,
        sleepEnd: sleepEnd?.toISOString() ?? null,
      },
    ]),
  );
  const liftsByDate = new Map<string, string[]>();
  for (const l of lifts) {
    const list = liftsByDate.get(l.date);
    if (list) list.push(l.name);
    else liftsByDate.set(l.date, [l.name]);
  }

  const days: ActivityDayDto[] = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
    const date = addDays(from, i);
    const names = liftsByDate.get(date) ?? [];
    return {
      date,
      ...(byDate.get(date) ?? emptyValues()),
      ...(healthByDate.get(date) ?? emptyHealth()),
      gym: names.length > 0,
      lifts: names,
    };
  });

  const { grants } = connection;
  return {
    connection,
    units: profile.units,
    today,
    timeZone: profile.timeZone,
    days,
    avg7: average7Health(days),
    grants,
    ready: grants.sleep || grants.heart ? computeReady(health, today, grants) : null,
    accessContact: env.FITBIT_ACCESS_CONTACT ?? null,
    enabled: features(env).health,
  };
}

/**
 * Writes the synced values for each date (insert or overwrite all four, nulls included) with
 * `syncedAt`. Dates not in `days` are left as they are.
 */
export async function upsertActivityDays(
  userId: string,
  days: Record<string, ActivityDayValues>,
  syncedAt: Date,
  q: Q = db,
): Promise<void> {
  const rows = Object.entries(days).map(([date, v]) => {
    if (!isIsoDate(date)) throw new Error(`upsertActivityDays: bad date ${date}`);
    return {
      userId,
      date,
      steps: v.steps,
      activeMinutes: v.activeMinutes,
      caloriesKcal: v.caloriesKcal,
      distanceM: v.distanceM,
      syncedAt,
    };
  });
  if (rows.length === 0) return;
  await q
    .insert(activityDay)
    .values(rows)
    .onConflictDoUpdate({
      target: [activityDay.userId, activityDay.date],
      set: {
        steps: sql`excluded.steps`,
        activeMinutes: sql`excluded.active_minutes`,
        caloriesKcal: sql`excluded.calories_kcal`,
        distanceM: sql`excluded.distance_m`,
        syncedAt: sql`excluded.synced_at`,
      },
    });
}

/** Deletes every activity_day row of the user (disconnect, another Google account). */
export async function deleteActivity(userId: string, tx: Q = db): Promise<number> {
  const deleted = await tx
    .delete(activityDay)
    .where(eq(activityDay.userId, userId))
    .returning({ date: activityDay.date });
  return deleted.length;
}

const HEALTH_COLUMN = {
  sleepMin: 'sleep_min',
  inBedMin: 'in_bed_min',
  deepMin: 'deep_min',
  lightMin: 'light_min',
  remMin: 'rem_min',
  awakeMin: 'awake_min',
  sleepStart: 'sleep_start',
  sleepEnd: 'sleep_end',
  restingHr: 'resting_hr',
  hrvMs: 'hrv_ms',
} as const satisfies Record<keyof HealthDayValues, string>;

type HealthInsert = typeof healthDay.$inferInsert;

/** An ISO instant (sleepStart / sleepEnd) as a Date; null stays null. */
function instant(date: string, key: string, v: string | null): Date | null {
  if (v == null) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(`upsertHealthDays: bad ${key} on ${date}`);
  return d;
}

/**
 * Writes sleep and heart values for each date with `syncedAt`. Only the keys present in each
 * date's partial are written (a null among them is written as null), so a sleep-only update
 * never touches the heart values and the other way round. A date with no keys is skipped;
 * dates not in `days` are left as they are.
 */
export async function upsertHealthDays(
  userId: string,
  days: Record<string, Partial<HealthDayValues>>,
  syncedAt: Date,
  q: Q = db,
): Promise<void> {
  // One statement per set of keys: the ON CONFLICT update must name exactly those columns.
  const groups = new Map<string, { keys: (keyof HealthDayValues)[]; rows: HealthInsert[] }>();
  for (const [date, v] of Object.entries(days)) {
    if (!isIsoDate(date)) throw new Error(`upsertHealthDays: bad date ${date}`);
    const keys = HEALTH_KEYS.filter((k) => v[k] !== undefined);
    if (keys.length === 0) continue;
    const row: HealthInsert = { userId, date, syncedAt };
    for (const k of keys) {
      if (k === 'sleepStart' || k === 'sleepEnd') row[k] = instant(date, k, v[k] ?? null);
      else {
        const n = v[k] ?? null;
        if (n != null && !(Number.isInteger(n) && n >= 0)) {
          throw new Error(`upsertHealthDays: bad ${k} on ${date}`);
        }
        row[k] = n;
      }
    }
    const sig = keys.join(',');
    const group = groups.get(sig);
    if (group) group.rows.push(row);
    else groups.set(sig, { keys, rows: [row] });
  }
  for (const { keys, rows } of groups.values()) {
    const set: Record<string, unknown> = { syncedAt: sql`excluded.synced_at` };
    for (const k of keys) set[k] = sql.raw(`excluded.${HEALTH_COLUMN[k]}`);
    await q
      .insert(healthDay)
      .values(rows)
      .onConflictDoUpdate({ target: [healthDay.userId, healthDay.date], set });
  }
}

/** Deletes the heart rate of every workout of the user; the workouts stay. */
async function deleteWorkoutHeart(userId: string, tx: Q): Promise<void> {
  await tx.delete(workoutHeart).where(eq(workoutHeart.userId, userId));
}

/**
 * Deletes every health_day row of the user and the heart rate of their workouts (disconnect,
 * another Google account). Pass a tx. Returns the health_day rows deleted.
 */
export async function deleteHealth(userId: string, tx: Q = db): Promise<number> {
  await deleteWorkoutHeart(userId, tx);
  const deleted = await tx
    .delete(healthDay)
    .where(eq(healthDay.userId, userId))
    .returning({ date: healthDay.date });
  return deleted.length;
}

/**
 * A scope withdrawn: sets that group's columns (sleep, or resting HR and HRV) to null for every
 * date of the user, then deletes the user's rows that have no value left. Heart also deletes the
 * heart rate of their workouts. Pass a tx.
 */
export async function deleteHealthColumns(
  userId: string,
  group: 'sleep' | 'heart',
  tx: Q = db,
): Promise<void> {
  if (group === 'heart') await deleteWorkoutHeart(userId, tx);
  const set: Partial<HealthInsert> = {};
  for (const k of HEALTH_GROUPS[group]) set[k] = null;
  await tx.update(healthDay).set(set).where(eq(healthDay.userId, userId));
  await tx
    .delete(healthDay)
    .where(and(eq(healthDay.userId, userId), ...HEALTH_KEYS.map((k) => isNull(healthDay[k]))));
}

/**
 * A sync read a group successfully for [from, toExclusive): sets `keys` to null on the user's
 * dates in that range that are not in `keep` (Google no longer returns them, e.g. a deleted
 * night), then deletes the user's rows in the range that have no value left. Pass a tx: the
 * sync's write and this clean-up are one change.
 */
export async function clearHealthValues(
  userId: string,
  keys: readonly (keyof HealthDayValues)[],
  from: string,
  toExclusive: string,
  keep: readonly string[],
  tx: Q = db,
): Promise<void> {
  if (keys.length === 0) return;
  if (!isIsoDate(from) || !isIsoDate(toExclusive)) {
    throw new Error('clearHealthValues: bad range');
  }
  const inRange = and(
    eq(healthDay.userId, userId),
    gte(healthDay.date, from),
    lt(healthDay.date, toExclusive),
  );
  const set: Partial<HealthInsert> = {};
  for (const k of keys) set[k] = null;
  const kept = keep.filter(isIsoDate);
  await tx
    .update(healthDay)
    .set(set)
    .where(kept.length ? and(inRange, notInArray(healthDay.date, kept)) : inRange);
  await tx.delete(healthDay).where(and(inRange, ...HEALTH_KEYS.map((k) => isNull(healthDay[k]))));
}
