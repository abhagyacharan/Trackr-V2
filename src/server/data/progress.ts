import { and, asc, eq } from 'drizzle-orm';
import {
  bestByReps,
  bestOf,
  chartPoints,
  dayBests,
  liftMetric,
  liftSummary,
  type StatSet,
} from '@/modules/progress/lift-stats';
import { computeSleepLift } from '@/modules/insights/sleep-lift';
import { computeStall } from '@/modules/insights/stall';
import { DEFAULT_TARGET, computeStreak } from '@/modules/progress/streak';
import type { LiftInsightsDto } from '@/modules/insights/types';
import type {
  LiftDto,
  LiftRange,
  LiftSummaryDto,
  Metric,
  ProgressDto,
} from '@/modules/progress/types';
import { addDays, todayIn } from '@/modules/today/dates';
import type { SetDto } from '@/modules/today/types';
import { db } from '../db';
import { exercise, liftSet } from '../db/schema';
import { getHabits } from './habits';
import { getGrants, healthPoints, stepsBetween } from './insights';
import { getProfile } from './profile';
import { setColumns, toSetDto } from './lifts';

// Reads for 2a Progress and 2b Lift (spec m2-progress-habits §1, §4). Every function takes the
// signed-in `userId` and filters by it.

/** Lifts last logged on or after today − 90 days are "recent" on 2a. */
export const RECENT_DAYS = 90;

/** Days of history per page on 2b. */
export const HISTORY_PAGE_DAYS = 20;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const exerciseColumns = {
  id: exercise.id,
  name: exercise.name,
  kind: exercise.kind,
  perDumbbell: exercise.perDumbbell,
  muscle: exercise.muscle,
  subgroup: exercise.subgroup,
  archivedAt: exercise.archivedAt,
};

/**
 * 2a for the signed-in user: the streak over every gym day, this calendar month (profile time
 * zone) in gym days and PR sets, the active habits' last 7 days, and every non-archived
 * exercise with at least one set, newest lastLogged first.
 */
export async function getProgress(userId: string, now: Date = new Date()): Promise<ProgressDto> {
  const profile = await getProfile(userId);
  const today = todayIn(profile.timeZone, now);

  const [sets, exercises, habits] = await Promise.all([
    db
      .select({
        id: liftSet.id,
        exerciseId: liftSet.exerciseId,
        date: liftSet.date,
        weightG: liftSet.weightG,
        reps: liftSet.reps,
        prKind: liftSet.prKind,
        loggedAt: liftSet.loggedAt,
      })
      .from(liftSet)
      .where(eq(liftSet.userId, userId)),
    db.select(exerciseColumns).from(exercise).where(eq(exercise.userId, userId)),
    getHabits(userId, now),
  ]);

  const byExercise = new Map<string, StatSet[]>();
  const gymDates = new Set<string>();
  const month = today.slice(0, 7);
  const monthDays = new Set<string>();
  let monthPrs = 0;
  for (const s of sets) {
    const stat: StatSet = { ...s, loggedAt: s.loggedAt.toISOString() };
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(stat);
    else byExercise.set(s.exerciseId, [stat]);
    gymDates.add(s.date);
    if (s.date.slice(0, 7) === month) {
      monthDays.add(s.date);
      if (s.prKind != null) monthPrs += 1;
    }
  }

  const lifts: LiftSummaryDto[] = exercises
    .filter((e) => e.archivedAt == null && byExercise.has(e.id))
    .map((e) => {
      const lift = byExercise.get(e.id)!;
      const summary = liftSummary(e, lift, today);
      // Stalled depends on training only here: no Fitbit inputs.
      const stall = computeStall({
        today,
        metric: summary.metric,
        sets: lift,
        health: null,
        steps: null,
      });
      return stall
        ? { ...summary, stalledSince: stall.lastPr?.date ?? lift.map((s) => s.date).sort()[0]! }
        : summary;
    })
    .sort(
      (a, b) =>
        (a.lastLogged < b.lastLogged ? 1 : a.lastLogged > b.lastLogged ? -1 : 0) ||
        a.name.localeCompare(b.name) ||
        (a.id < b.id ? -1 : 1),
    );

  return {
    profile: { units: profile.units, timeZone: profile.timeZone },
    streak: computeStreak({
      gymDates: [...gymDates],
      today,
      target: profile.daysPerWeek ?? DEFAULT_TARGET,
    }),
    month: { gymDays: monthDays.size, prs: monthPrs },
    habitsWeek: habits.active.map((h) => ({ id: h.id, name: h.name, last7: h.last7 })),
    lifts,
    recentCutoff: addDays(today, -RECENT_DAYS),
  };
}

const NO_INSIGHTS: LiftInsightsDto = { stall: null, sleep: null };

/** LiftDto.insights for the signed-in user's lift (`sets` are already the user's own). */
async function liftInsights(
  userId: string,
  today: string,
  metric: Metric,
  sets: SetDto[],
  days: { date: string }[],
): Promise<LiftInsightsDto> {
  const grants = await getGrants(userId);
  const from42 = addDays(today, -41);
  const [health, steps] = await Promise.all([
    grants && (grants.sleep || grants.heart)
      ? healthPoints(
          userId,
          grants,
          from42,
          today,
          days.map((d) => d.date),
        )
      : null,
    grants ? stepsBetween(userId, from42, today) : null,
  ]);
  const stall = computeStall({ today, metric, sets, health, steps });
  const sleep = grants?.sleep && health ? computeSleepLift({ sets, health }) : null;
  return { stall, sleep };
}

/**
 * 2b for one of the signed-in user's exercises (archived ones too), or null when the id is not
 * a UUID, missing or another user's (the same answer: 404). Points are cut to `range`; best and
 * bestByReps are all-time. History: days newest first, HISTORY_PAGE_DAYS a page, starting
 * before `cursor` (the previous page's last date) when given.
 */
export async function getLift(
  userId: string,
  exerciseId: string,
  range: LiftRange,
  cursor: string | null = null,
  now: Date = new Date(),
): Promise<LiftDto | null> {
  if (!UUID_RE.test(exerciseId)) return null;
  const [ex] = await db
    .select(exerciseColumns)
    .from(exercise)
    .where(and(eq(exercise.id, exerciseId), eq(exercise.userId, userId)))
    .limit(1);
  if (!ex) return null;

  const [profile, rows] = await Promise.all([
    getProfile(userId),
    db
      .select(setColumns)
      .from(liftSet)
      .where(and(eq(liftSet.userId, userId), eq(liftSet.exerciseId, exerciseId)))
      .orderBy(asc(liftSet.date), asc(liftSet.loggedAt), asc(liftSet.id)),
  ]);
  const today = todayIn(profile.timeZone, now);
  const sets = rows.map(toSetDto);

  const metric = liftMetric(ex.kind, sets);
  const days = dayBests(sets, metric);

  // Insights (M7) from all of the lift's sets; Fitbit inputs only with the matching grant.
  // Only on the first page: a history page (cursor set) answers none, and the client keeps the
  // first page's (appendPage in progress-read.ts), so paging reads no Fitbit data.
  const insights =
    cursor === null ? await liftInsights(userId, today, metric, sets, days) : NO_INSIGHTS;

  const setsByDate = new Map<string, SetDto[]>();
  for (const s of sets) {
    const list = setsByDate.get(s.date);
    if (list) list.push(s);
    else setsByDate.set(s.date, [s]);
  }
  const older = days.filter((d) => cursor === null || d.date < cursor).reverse();
  const page = older.slice(0, HISTORY_PAGE_DAYS);
  const nextCursor = older.length > page.length ? page[page.length - 1]!.date : null;

  return {
    insights,
    profile: { units: profile.units },
    exercise: {
      id: ex.id,
      name: ex.name,
      kind: ex.kind,
      perDumbbell: ex.perDumbbell,
      muscle: ex.muscle,
      subgroup: ex.subgroup,
    },
    metric,
    range,
    points: chartPoints(days, range, today),
    best: bestOf(days),
    bestByReps: bestByReps(sets),
    history: page.map((d) => ({
      date: d.date,
      sets: setsByDate.get(d.date)!,
      bestSetId: d.bestSetId,
    })),
    nextCursor,
  };
}
