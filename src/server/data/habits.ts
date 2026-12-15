import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import type { HabitDto, HabitTodayDto } from '@/modules/progress/types';
import { addDays, todayIn } from '@/modules/today/dates';
import { db } from '../db';
import { habit, habitTick } from '../db/schema';
import { getProfile } from './profile';
import type { Q } from './lifts';

// Reads of the user's habits and ticks. Every function takes the signed-in `userId` and
// filters by it.

export type HabitLists = { active: HabitDto[]; archived: HabitDto[] };

/**
 * The user's habits for 4d: active by position, archived newest archived first, each with
 * the last 7 days ending today in the profile's time zone (oldest first).
 */
export async function getHabits(
  userId: string,
  now: Date = new Date(),
  q: Q = db,
): Promise<HabitLists> {
  const profile = await getProfile(userId);
  const today = todayIn(profile.timeZone, now);
  const from = addDays(today, -6);
  const [rows, ticks] = await Promise.all([
    q
      .select({
        id: habit.id,
        name: habit.name,
        position: habit.position,
        archivedAt: habit.archivedAt,
      })
      .from(habit)
      .where(eq(habit.userId, userId))
      .orderBy(asc(habit.position), asc(habit.createdAt), asc(habit.id)),
    q
      .select({ habitId: habitTick.habitId, date: habitTick.date })
      .from(habitTick)
      .where(
        and(eq(habitTick.userId, userId), gte(habitTick.date, from), lte(habitTick.date, today)),
      ),
  ]);

  const ticked = new Set(ticks.map((t) => `${t.habitId}|${t.date}`));
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const toDto = (r: (typeof rows)[number]): HabitDto => ({
    id: r.id,
    name: r.name,
    position: r.position,
    archived: r.archivedAt != null,
    last7: days.map((d) => ticked.has(`${r.id}|${d}`)),
  });

  const active = rows.filter((r) => r.archivedAt == null).map(toDto);
  const archived = rows
    .filter((r) => r.archivedAt != null)
    .sort((a, b) => b.archivedAt!.getTime() - a.archivedAt!.getTime())
    .map(toDto);
  return { active, archived };
}

/** The user's active habits by position, each ticked on `date` or not (TodayBootstrap). */
export async function getHabitsOn(userId: string, date: string): Promise<HabitTodayDto[]> {
  const rows = await db
    .select({
      id: habit.id,
      name: habit.name,
      position: habit.position,
      tickDate: habitTick.date,
    })
    .from(habit)
    .leftJoin(
      habitTick,
      and(
        eq(habitTick.habitId, habit.id),
        eq(habitTick.userId, habit.userId),
        eq(habitTick.date, date),
      ),
    )
    .where(and(eq(habit.userId, userId), isNull(habit.archivedAt)))
    .orderBy(asc(habit.position), asc(habit.createdAt), asc(habit.id));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    position: r.position,
    doneToday: r.tickDate != null,
  }));
}
