import { and, asc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { DEFAULT_TARGET, weekOf, weekStart } from '@/modules/progress/streak';
import type { WeekDto } from '@/modules/progress/types';
import { addDays, isAcceptedDate, todayIn } from '@/modules/today/dates';
import { grantsOf } from '@/modules/activity/scopes';
import { computeReady } from '@/modules/insights/ready';
import { nextUp } from '@/modules/today/next-up';
import type { ExerciseDto, TodayBootstrap } from '@/modules/today/types';
import { db } from '../db';
import {
  exercise,
  googleConnection,
  liftSet,
  splitDayExercise,
  user,
  workoutDay,
} from '../db/schema';
import { getHabitsOn } from './habits';
import { healthPoints } from './insights';
import { getProfile } from './profile';
import { lastTrainedByDay, lastTrainingBefore, setColumns, splitDaysOf, toSetDto } from './lifts';

/** Weeks of gym dates read first for TodayBootstrap.week; widened only for a longer streak. */
export const STREAK_WINDOW_WEEKS = 12;

/**
 * TodayBootstrap.week without reading the whole history: gym dates from `weeks` weeks before
 * this one. If the streak reaches back to the window's edge, the window grows (×4) and is read
 * again, so the result equals weekOf over every gym date.
 */
export async function currentWeek(
  userId: string,
  today: string,
  target: number,
  weeks: number = STREAK_WINDOW_WEEKS,
): Promise<WeekDto> {
  const start = weekStart(today);
  for (let w = Math.max(1, weeks); ; w *= 4) {
    const rows = await db
      .selectDistinct({ date: liftSet.date })
      .from(liftSet)
      .where(and(eq(liftSet.userId, userId), gte(liftSet.date, addDays(start, -7 * w))));
    const week = weekOf({ gymDates: rows.map((r) => r.date), today, target });
    // A run shorter than the window ended on a week inside it, read in full.
    if (week.streakBefore < w) return week;
  }
}

export class InvalidDateError extends Error {
  constructor() {
    super('Date out of range');
    this.name = 'InvalidDateError';
  }
}

/**
 * Everything 1a Today needs for `date` (architecture.md "GET /api/today"), for the signed-in
 * user only. Throws InvalidDateError unless `date` is a real date from 2000-01-01 to today + 1
 * in the profile's time zone.
 */
export async function getTodayBootstrap(
  userId: string,
  date: string,
  now: Date = new Date(),
): Promise<TodayBootstrap> {
  const profile = await getProfile(userId);
  if (!isAcceptedDate(date, profile.timeZone, now)) throw new InvalidDateError();

  const lastDates = db
    .select({
      exerciseId: liftSet.exerciseId,
      lastDate: sql<string>`max(${liftSet.date})`.as('last_date'),
    })
    .from(liftSet)
    .where(and(eq(liftSet.userId, userId), lt(liftSet.date, date)))
    .groupBy(liftSet.exerciseId)
    .as('ld');

  const [
    [account],
    [fitbit],
    days,
    dayExercises,
    [chosen],
    todayRows,
    last,
    lastTrained,
    bestRows,
    e1rmRows,
    lastSessionRows,
    habits,
    week,
    health,
  ] = await Promise.all([
    db.select({ emailVerified: user.emailVerified }).from(user).where(eq(user.id, userId)),
    db
      .select({ status: googleConnection.status, scopes: googleConnection.scopes })
      .from(googleConnection)
      .where(eq(googleConnection.userId, userId)),
    splitDaysOf(db, userId),
    db
      .select({ splitDayId: splitDayExercise.splitDayId, exerciseId: splitDayExercise.exerciseId })
      .from(splitDayExercise)
      .where(eq(splitDayExercise.userId, userId))
      .orderBy(asc(splitDayExercise.position), asc(splitDayExercise.exerciseId)),
    db
      .select({ splitDayId: workoutDay.splitDayId })
      .from(workoutDay)
      .where(and(eq(workoutDay.userId, userId), eq(workoutDay.date, date))),
    db
      .select(setColumns)
      .from(liftSet)
      .where(and(eq(liftSet.userId, userId), eq(liftSet.date, date)))
      .orderBy(asc(liftSet.loggedAt), asc(liftSet.id)),
    lastTrainingBefore(db, userId, date),
    lastTrainedByDay(db, userId, date),
    db
      .select({
        exerciseId: liftSet.exerciseId,
        reps: liftSet.reps,
        best: sql<number>`max(${liftSet.weightG})`.mapWith(Number),
      })
      .from(liftSet)
      .where(and(eq(liftSet.userId, userId), sql`${liftSet.date} <= ${date}`))
      .groupBy(liftSet.exerciseId, liftSet.reps),
    db
      .select({
        exerciseId: liftSet.exerciseId,
        best: sql<number | null>`max(${liftSet.e1rmG})`,
      })
      .from(liftSet)
      .where(and(eq(liftSet.userId, userId), sql`${liftSet.date} <= ${date}`))
      .groupBy(liftSet.exerciseId),
    db
      .select(setColumns)
      .from(liftSet)
      .innerJoin(
        lastDates,
        and(eq(liftSet.exerciseId, lastDates.exerciseId), eq(liftSet.date, lastDates.lastDate)),
      )
      .where(eq(liftSet.userId, userId))
      .orderBy(asc(liftSet.loggedAt), asc(liftSet.id)),
    getHabitsOn(userId, date),
    currentWeek(userId, todayIn(profile.timeZone, now), profile.daysPerWeek ?? DEFAULT_TARGET),
    // Ready (M7): the 31 dates ending `date`, read alongside the rest (no extra round trip);
    // the grants below decide which values count.
    healthPoints(userId, { sleep: true, heart: true }, addDays(date, -30), date),
  ]);

  // Ready only with a sleep or heart grant, from the granted metrics alone.
  const grants = fitbit ? grantsOf(fitbit.scopes) : null;
  const ready =
    grants && (grants.sleep || grants.heart) ? computeReady(health, date, grants) : null;

  const todaySets = todayRows.map(toSetDto);
  const loggedToday = [...new Set(todaySets.map((s) => s.exerciseId))];

  // Active exercises, plus archived ones that have sets on this date.
  const exerciseRows = await db
    .select({
      id: exercise.id,
      name: exercise.name,
      kind: exercise.kind,
      perDumbbell: exercise.perDumbbell,
      muscle: exercise.muscle,
      subgroup: exercise.subgroup,
      catalogKey: exercise.catalogKey,
      archivedAt: exercise.archivedAt,
    })
    .from(exercise)
    .where(
      and(
        eq(exercise.userId, userId),
        loggedToday.length
          ? or(isNull(exercise.archivedAt), inArray(exercise.id, loggedToday))
          : isNull(exercise.archivedAt),
      ),
    )
    .orderBy(asc(exercise.nameKey));

  const bestByReps = new Map<string, Record<number, number>>();
  for (const r of bestRows) {
    const m = bestByReps.get(r.exerciseId) ?? {};
    m[r.reps] = r.best;
    bestByReps.set(r.exerciseId, m);
  }
  const bestE1rm = new Map(
    e1rmRows.map((r) => [r.exerciseId, r.best == null ? null : Number(r.best)]),
  );
  const lastSession = new Map<string, { date: string; sets: ReturnType<typeof toSetDto>[] }>();
  for (const r of lastSessionRows) {
    const s = toSetDto(r);
    const entry = lastSession.get(s.exerciseId) ?? { date: s.date, sets: [] };
    entry.sets.push(s);
    lastSession.set(s.exerciseId, entry);
  }

  const exercises: ExerciseDto[] = exerciseRows.map((e) => ({
    id: e.id,
    name: e.name,
    kind: e.kind,
    perDumbbell: e.perDumbbell,
    muscle: e.muscle,
    subgroup: e.subgroup,
    catalogKey: e.catalogKey,
    lastSession: lastSession.get(e.id) ?? null,
    bestByReps: bestByReps.get(e.id) ?? {},
    bestE1rmG: bestE1rm.get(e.id) ?? null,
    archived: e.archivedAt != null,
  }));

  const exercisesByDay = new Map<string, string[]>();
  for (const r of dayExercises) {
    const list = exercisesByDay.get(r.splitDayId) ?? [];
    list.push(r.exerciseId);
    exercisesByDay.set(r.splitDayId, list);
  }

  const chosenDayId = chosen?.splitDayId ?? null;
  const trainedToday = todaySets.length > 0;
  const up = nextUp({ date, days, chosenDayId, trainedToday, last });
  const daysPerWeek = profile.daysPerWeek ?? DEFAULT_TARGET;

  return {
    date,
    ready,
    profile: { units: profile.units, timeZone: profile.timeZone, daysPerWeek },
    splitDays: days.map((d) => ({
      id: d.id,
      name: d.name,
      isRest: d.isRest,
      position: d.position,
      exerciseIds: exercisesByDay.get(d.id) ?? [],
      lastTrained: lastTrained.get(d.id) ?? null,
    })),
    chosenDayId,
    nextUp: up ?? { dayId: null, isRest: false, trainAnyway: null },
    trainedToday,
    exercises,
    todaySets,
    banners: {
      verifyEmail: account ? !account.emailVerified : false,
      fitbitReconnect: fitbit?.status === 'expired',
    },
    habits,
    week,
  };
}
