import { asc, countDistinct, eq, sql } from 'drizzle-orm';
import { db } from '../db';
import {
  account,
  activityDay,
  exercise,
  habit,
  healthDay,
  liftSet,
  splitDay,
  user,
} from '../db/schema';
import { getProfile } from './profile';

// 4a, 4h and 4i (spec m4-account-data §1). Every function takes the signed-in `userId` and
// filters by it. Counts include archived habits and exercises: they are exported and deleted too.

export type SignInMethod = 'google' | 'password';

export type SettingsDto = {
  account: {
    email: string;
    name: string;
    emailVerified: boolean;
    methods: SignInMethod[];
    createdAt: string;
  };
  profile: { units: 'kg' | 'lb'; timeZone: string; daysPerWeek: number | null };
  counts: {
    sets: number;
    daysLogged: number;
    fitbitDays: number;
    habits: number;
    exercises: number;
    splitDays: number;
  };
};

export class AccountNotFoundError extends Error {
  constructor() {
    super('Account not found');
    this.name = 'AccountNotFoundError';
  }
}

/** Better Auth's provider ids → the methods 4a shows ('credential' is the password). */
const METHOD_OF: Record<string, SignInMethod> = { credential: 'password', google: 'google' };
const METHOD_ORDER: SignInMethod[] = ['google', 'password'];

/** The account part of 4a and the export: email, name, verified, sign-in methods, created. */
export async function getAccount(userId: string): Promise<SettingsDto['account']> {
  const [[row], providers] = await Promise.all([
    db
      .select({
        email: user.email,
        name: user.name,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1),
    db
      .select({ providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, userId))
      .orderBy(asc(account.providerId)),
  ]);
  if (!row) throw new AccountNotFoundError();
  const found = new Set(providers.map((p) => METHOD_OF[p.providerId]).filter(Boolean));
  return {
    email: row.email,
    name: row.name,
    emailVerified: row.emailVerified,
    methods: METHOD_ORDER.filter((m) => found.has(m)),
    createdAt: row.createdAt.toISOString(),
  };
}

const count = sql<number>`count(*)::int`;

/** What 4h lists and 4i says goes, for the signed-in user. */
export async function getCounts(userId: string): Promise<SettingsDto['counts']> {
  const [[sets], [fitbit], [habits], [exercises], [splitDays]] = await Promise.all([
    db
      .select({ sets: count, days: countDistinct(liftSet.date) })
      .from(liftSet)
      .where(eq(liftSet.userId, userId)),
    // Dates with an activity_day or a health_day row (same rule as the 4f synced-days count).
    db.execute<{ n: number }>(sql`
      select count(*)::int as n from (
        select ${activityDay.date} as d from ${activityDay} where ${activityDay.userId} = ${userId}
        union
        select ${healthDay.date} as d from ${healthDay} where ${healthDay.userId} = ${userId}
      ) as days`),
    db.select({ n: count }).from(habit).where(eq(habit.userId, userId)),
    db.select({ n: count }).from(exercise).where(eq(exercise.userId, userId)),
    db.select({ n: count }).from(splitDay).where(eq(splitDay.userId, userId)),
  ]);
  return {
    sets: sets?.sets ?? 0,
    // A day logged is a date with at least one set (architecture.md "Data model").
    daysLogged: Number(sets?.days ?? 0),
    fitbitDays: fitbit?.n ?? 0,
    habits: habits?.n ?? 0,
    exercises: exercises?.n ?? 0,
    splitDays: splitDays?.n ?? 0,
  };
}

/** 4a for the signed-in user: account, preferences and counts. */
export async function getSettings(userId: string): Promise<SettingsDto> {
  const [acc, profile, counts] = await Promise.all([
    getAccount(userId),
    getProfile(userId),
    getCounts(userId),
  ]);
  return {
    account: acc,
    profile: {
      units: profile.units,
      timeZone: profile.timeZone,
      daysPerWeek: profile.daysPerWeek,
    },
    counts,
  };
}
