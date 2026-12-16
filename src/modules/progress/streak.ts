import { addDays, daysBetween } from '@/modules/today/dates';
import type { StreakDto, WeekDto } from './types';

// The weekly streak (flows 02 "Streak"; architecture.md "Rules the code implements").
//
// - Weeks are ISO weeks, Monday to Sunday, of floating dates. Time zones are the caller's
//   job: pass `today` as the profile's date (todayIn(profile.timeZone, now)); gym dates are
//   already floating dates in that zone.
// - A gym day is a date with at least one set. A week is met when its gym days ≥ the target
//   (profile.days_per_week). The current target is used for every week (MVP).
// - The streak is the met weeks in a row ending last week, plus 1 once this week is met:
//   the week in progress never breaks it.
//
// Pure and client-safe. Two ways in:
// - Server: `computeStreak({ gymDates, today, target })` from the full history, and
//   `weekOf(...)` for TodayBootstrap.week.
// - Client (offline): `streakFromWeek(week, target, today, before?)` rebuilds the StreakDto
//   from TodayBootstrap.week alone. After logging a set offline, add its date to
//   `week.gymDates` (when date ≥ week.start) and call it again. If Monday passed since the
//   bootstrap was loaded, the finished weeks are rolled into the streak here.
//   `last8` is exact for the streak run and the week just before it; older weeks are only
//   known if `before` is passed (e.g. from the last ProgressDto.streak.last8), otherwise they
//   read 'missed'. Today's card needs only `weeks` and `thisWeek`, which are always exact.

type WeekState = 'met' | 'missed';

/** The target while profile.days_per_week is null (before onboarding; its form's default). */
export const DEFAULT_TARGET = 3;

/** The Monday of `date`'s ISO week. */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

const clampTarget = (target: number) => Math.min(7, Math.max(1, Math.round(target) || 1));

/** Distinct gym days per week start. */
function countByWeek(gymDates: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const d of new Set(gymDates)) {
    const w = weekStart(d);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return counts;
}

/**
 * This week's WeekDto (TodayBootstrap.week) from every gym date the user has: this week's
 * gym dates and the met weeks in a row ending last week.
 */
export function weekOf(input: {
  gymDates: readonly string[];
  today: string;
  target: number;
}): WeekDto {
  const target = clampTarget(input.target);
  const start = weekStart(input.today);
  const counts = countByWeek(input.gymDates);
  let streakBefore = 0;
  for (let w = addDays(start, -7); (counts.get(w) ?? 0) >= target; w = addDays(w, -7)) {
    streakBefore += 1;
  }
  const end = addDays(start, 6);
  const gymDates = [...new Set(input.gymDates)].filter((d) => d >= start && d <= end).sort();
  return { start, gymDates, streakBefore };
}

/**
 * The StreakDto from a WeekDto (see the file comment). `before`: the states of the 7 weeks
 * before `week.start`, oldest first, if known.
 */
export function streakFromWeek(
  week: WeekDto,
  target: number,
  today: string,
  before?: readonly ('met' | 'missed' | 'now')[],
): StreakDto {
  const goal = clampTarget(target);
  const current = weekStart(today);
  const counts = countByWeek(week.gymDates.filter((d) => d >= week.start));

  const states: WeekState[] = [];
  if (before && before.length >= 7) {
    for (const s of before.slice(-7)) states.push(s === 'met' ? 'met' : 'missed');
  } else {
    for (let i = 7; i >= 1; i--) states.push(i <= week.streakBefore ? 'met' : 'missed');
  }

  // Weeks that ended since the WeekDto was made (offline across a Monday).
  let streak = week.streakBefore;
  for (let w = week.start; w < current; w = addDays(w, 7)) {
    const met = (counts.get(w) ?? 0) >= goal;
    streak = met ? streak + 1 : 0;
    states.push(met ? 'met' : 'missed');
  }

  const end = addDays(current, 6);
  const days = Array.from({ length: 7 }, () => false);
  for (const d of new Set(week.gymDates)) {
    if (d >= current && d <= end) days[daysBetween(current, d)] = true;
  }
  const done = days.filter(Boolean).length;

  const last7 = states.slice(-7);
  return {
    weeks: streak + (done >= goal ? 1 : 0),
    target: goal,
    thisWeek: { start: current, done, days, todayIndex: daysBetween(current, today) },
    last8: [
      ...last7.map((state, i) => ({ start: addDays(current, (i - 7) * 7), state })),
      { start: current, state: 'now' as const },
    ],
  };
}

/** The StreakDto from the user's full gym-day history (server). */
export function computeStreak(input: {
  gymDates: readonly string[];
  today: string;
  target: number;
}): StreakDto {
  const goal = clampTarget(input.target);
  const week = weekOf(input);
  const counts = countByWeek(input.gymDates);
  const before = Array.from({ length: 7 }, (_, i): WeekState => {
    const w = addDays(week.start, (i - 7) * 7);
    return (counts.get(w) ?? 0) >= goal ? 'met' : 'missed';
  });
  return streakFromWeek(week, goal, input.today, before);
}
