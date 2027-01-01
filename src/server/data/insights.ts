import { and, asc, eq, gte, inArray, lte, or } from 'drizzle-orm';
import { grantsOf } from '@/modules/activity/scopes';
import type { HealthGrants } from '@/modules/activity/types';
import type { HealthPoint } from '@/modules/insights/types';
import { db } from '../db';
import { activityDay, googleConnection, healthDay } from '../db/schema';

// Reads that feed the M7 insights (spec m7-insights). Every function takes the signed-in
// `userId` and filters by it. Values of a group the user has not granted stay null.

/** The user's granted optional groups, or null when there is no Google connection. */
export async function getGrants(userId: string): Promise<HealthGrants | null> {
  const [row] = await db
    .select({ scopes: googleConnection.scopes })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  return row ? grantsOf(row.scopes) : null;
}

/** Whether Google ended the connection: nothing is read until the user reconnects. */
export async function isExpired(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ status: googleConnection.status })
    .from(googleConnection)
    .where(eq(googleConnection.userId, userId))
    .limit(1);
  return row?.status === 'expired';
}

/**
 * `health_day` as HealthPoints for the dates from `from` to `to` (inclusive) plus the extra
 * `dates`; sleep from the sleep grant only, resting heart rate and HRV from the heart grant only.
 */
export async function healthPoints(
  userId: string,
  grants: HealthGrants,
  from: string,
  to: string,
  dates: readonly string[] = [],
): Promise<HealthPoint[]> {
  const inRange = and(gte(healthDay.date, from), lte(healthDay.date, to));
  const rows = await db
    .select({
      date: healthDay.date,
      sleepMin: healthDay.sleepMin,
      hrvMs: healthDay.hrvMs,
      restingHr: healthDay.restingHr,
    })
    .from(healthDay)
    .where(
      and(
        eq(healthDay.userId, userId),
        dates.length ? or(inRange, inArray(healthDay.date, [...dates])) : inRange,
      ),
    )
    .orderBy(asc(healthDay.date));
  return rows.map((r) => ({
    date: r.date,
    sleepMin: grants.sleep ? r.sleepMin : null,
    hrvMs: grants.heart ? r.hrvMs : null,
    restingHr: grants.heart ? r.restingHr : null,
  }));
}

/** Steps per date from `from` to `to` (inclusive), oldest first. */
export async function stepsBetween(
  userId: string,
  from: string,
  to: string,
): Promise<{ date: string; steps: number | null }[]> {
  return db
    .select({ date: activityDay.date, steps: activityDay.steps })
    .from(activityDay)
    .where(
      and(eq(activityDay.userId, userId), gte(activityDay.date, from), lte(activityDay.date, to)),
    )
    .orderBy(asc(activityDay.date));
}
