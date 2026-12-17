import { and, asc, eq, gte, lte, min, sql } from 'drizzle-orm';
import type {
  ActivityDayDto,
  ActivityDayValues,
  ActivityDto,
  GoogleConnectionDto,
} from '@/modules/activity/types';
import { addDays, isIsoDate, todayIn } from '@/modules/today/dates';
import { db } from '../db';
import { activityDay, exercise, googleConnection, liftSet } from '../db/schema';
import { env, features } from '../env';
import type { Q } from './lifts';
import { getProfile } from './profile';

// Reads and writes for 3a, 4f and the Fitbit sync (spec m3-activity §1). Every function takes
// the signed-in `userId` and filters by it. Token columns are never selected here.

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

/** The user's Google connection for 4f / 3a; status 'none' with nulls when there is none. */
/** Only the connection's status (the tab dot, on every tab page): one row, no day count. */
export async function getGoogleStatus(userId: string): Promise<GoogleConnectionDto['status']> {
  const [row] = await db
    .select({ status: googleConnection.status })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  return row?.status ?? 'none';
}

export async function getGoogleConnection(userId: string): Promise<GoogleConnectionDto> {
  const [[row], [days]] = await Promise.all([
    db
      .select({
        status: googleConnection.status,
        googleEmail: googleConnection.googleEmail,
        lastSyncedAt: googleConnection.lastSyncedAt,
        refreshExpiresAt: googleConnection.refreshExpiresAt,
        lastError: googleConnection.lastError,
      })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId))
      .limit(1),
    db
      .select({
        count: sql<number>`count(*)::int`,
        first: sql<string | null>`min(${activityDay.date})::text`,
        last: sql<string | null>`max(${activityDay.date})::text`,
      })
      .from(activityDay)
      .where(eq(activityDay.userId, userId)),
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
    };
  }
  return {
    status: row.status,
    googleEmail: row.googleEmail,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    accessEndsAt: row.refreshExpiresAt?.toISOString() ?? null,
    lastError: row.lastError,
    syncedDays,
  };
}

/** Per metric, the rounded mean of the latest `AVG_DAYS` days (newest first) with a value. */
export function average7(days: readonly ActivityDayValues[]): ActivityDayValues {
  const out = emptyValues();
  for (const metric of METRICS) {
    const values: number[] = [];
    for (let i = days.length - 1; i >= 0 && values.length < AVG_DAYS; i--) {
      const v = days[i][metric];
      if (v != null) values.push(v);
    }
    out[metric] = values.length
      ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
      : null;
  }
  return out;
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

  const [connection, values, lifts] = await Promise.all([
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
  const liftsByDate = new Map<string, string[]>();
  for (const l of lifts) {
    const list = liftsByDate.get(l.date);
    if (list) list.push(l.name);
    else liftsByDate.set(l.date, [l.name]);
  }

  const days: ActivityDayDto[] = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
    const date = addDays(from, i);
    const names = liftsByDate.get(date) ?? [];
    return { date, ...(byDate.get(date) ?? emptyValues()), gym: names.length > 0, lifts: names };
  });

  return {
    connection,
    units: profile.units,
    today,
    timeZone: profile.timeZone,
    days,
    avg7: average7(days),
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
