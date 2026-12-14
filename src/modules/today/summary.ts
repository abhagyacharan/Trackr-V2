// What 1a Today shows, worked out from a TodayBootstrap (flows/01-today-log.md, screen 1a).
// Pure: the view renders these and the tests check them.
import type { ExerciseKind } from '@/modules/exercises/catalog';
import { gToDisplay, type Units } from '@/modules/lifts/units';
import { formatDay } from './format-date';
import type { ExerciseDto, SetDto, SplitDayDto, TodayBootstrap } from './types';

type SetLike = Pick<SetDto, 'weightG' | 'reps'>;

const NUMBER = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2, useGrouping: false });

/** Grams as the number shown in `units` ("17.5", "62.25", "135"). */
export function formatWeight(g: number, units: Units): string {
  return NUMBER.format(gToDisplay(g, units));
}

/**
 * A day's best set: the heaviest, then the most reps (bodyweight at 0 g: the most reps).
 * The first of equal sets wins. Null for no sets.
 */
export function bestSet<T extends SetLike>(sets: readonly T[]): T | null {
  let best: T | null = null;
  for (const s of sets) {
    if (!best || s.weightG > best.weightG || (s.weightG === best.weightG && s.reps > best.reps)) {
      best = s;
    }
  }
  return best;
}

/**
 * One set as text, with a real multiplication sign: "60 × 5"; bodyweight "25 reps" with no
 * added weight, "+10 × 8" with it.
 */
export function setText(set: SetLike, kind: ExerciseKind, units: Units): string {
  if (kind === 'bodyweight') {
    return set.weightG === 0
      ? `${set.reps} reps`
      : `+${formatWeight(set.weightG, units)} × ${set.reps}`;
  }
  return `${formatWeight(set.weightG, units)} × ${set.reps}`;
}

/** The split day Today shows (next up, or the day chosen or trained), with its place. */
export function shownDay(
  boot: Pick<TodayBootstrap, 'splitDays' | 'nextUp'>,
): { day: SplitDayDto; index: number; total: number } | null {
  const id = boot.nextUp.dayId;
  if (!id) return null;
  const index = boot.splitDays.findIndex((d) => d.id === id);
  if (index < 0) return null;
  return { day: boot.splitDays[index], index, total: boot.splitDays.length };
}

/** "Day 1 of 6". */
export function dayPosition(index: number, total: number): string {
  return `Day ${index + 1} of ${total}`;
}

/**
 * The day after the shown one in the rotation ("Next up after today" on desktop), or null
 * with no split or a one-day split.
 */
export function dayAfter(boot: Pick<TodayBootstrap, 'splitDays' | 'nextUp'>): SplitDayDto | null {
  const shown = shownDay(boot);
  if (!shown || shown.total < 2) return null;
  return boot.splitDays[(shown.index + 1) % shown.total];
}

/**
 * The day the rotation itself puts next (the 1c "Next up" mark), whatever was chosen today:
 * the entry after the latest day trained before today, a Rest entry giving way to its Train
 * anyway day. Without a choice this is the bootstrap's next up.
 */
export function rotationNextUp(
  boot: Pick<TodayBootstrap, 'date' | 'splitDays' | 'nextUp' | 'chosenDayId'>,
): string | null {
  const days = boot.splitDays;
  if (days.length === 0) return null;
  if (boot.chosenDayId === null) {
    return boot.nextUp.isRest ? boot.nextUp.trainAnyway : boot.nextUp.dayId;
  }
  let last = -1;
  let lastDate = '';
  days.forEach((d, i) => {
    if (d.lastTrained && d.lastTrained < boot.date && d.lastTrained > lastDate) {
      last = i;
      lastDate = d.lastTrained;
    }
  });
  for (let k = 1; k <= days.length; k++) {
    const d = days[(last + k + days.length) % days.length];
    if (!d.isRest) return d.id;
  }
  return null;
}

export type TodayRow = {
  exercise: ExerciseDto;
  /** The exercise's sets on the date, in logged order. */
  sets: SetDto[];
  /** In the shown day's list (false: logged today outside the day, appended). */
  inDay: boolean;
};

/**
 * Today's exercise rows: the shown day's exercises in split order, then exercises logged on
 * the date that are not in the day, in the order they were first logged. Rest days and no
 * split list only what was logged.
 */
export function workoutRows(
  boot: Pick<TodayBootstrap, 'splitDays' | 'nextUp' | 'exercises' | 'todaySets'>,
): TodayRow[] {
  const byId = new Map(boot.exercises.map((e) => [e.id, e]));
  const setsOf = new Map<string, SetDto[]>();
  for (const s of boot.todaySets) {
    const list = setsOf.get(s.exerciseId);
    if (list) list.push(s);
    else setsOf.set(s.exerciseId, [s]);
  }
  const shown = shownDay(boot);
  const dayIds = shown && !shown.day.isRest ? shown.day.exerciseIds : [];
  const rows: TodayRow[] = [];
  const seen = new Set<string>();
  for (const id of dayIds) {
    const exercise = byId.get(id);
    if (!exercise || seen.has(id)) continue;
    seen.add(id);
    rows.push({ exercise, sets: setsOf.get(id) ?? [], inDay: true });
  }
  for (const s of boot.todaySets) {
    if (seen.has(s.exerciseId)) continue;
    const exercise = byId.get(s.exerciseId);
    if (!exercise) continue;
    seen.add(s.exerciseId);
    rows.push({ exercise, sets: setsOf.get(s.exerciseId) ?? [], inDay: false });
  }
  return rows;
}

export type RowSummary = {
  /** The line under the name: "Last 17.5 × 8 · Mon 30 Nov · kg each" or "Not logged yet". */
  last: string;
  /** Today's sets, or null when none. */
  today: { best: SetDto; text: string; count: number; pr: boolean } | null;
  /** No history and nothing today: the row says "First log". */
  firstLog: boolean;
};

/** The text of one Today row. */
export function rowSummary(row: TodayRow, units: Units, today?: string): RowSummary {
  const { exercise, sets } = row;
  const lastBest = exercise.lastSession ? bestSet(exercise.lastSession.sets) : null;
  const each = exercise.kind === 'weights' && exercise.perDumbbell ? ` · ${units} each` : '';
  const last =
    exercise.lastSession && lastBest
      ? `Last ${setText(lastBest, exercise.kind, units)} · ${formatDay(exercise.lastSession.date, 'short', today)}${each}`
      : 'Not logged yet';
  const best = bestSet(sets);
  return {
    last,
    today: best
      ? {
          best,
          text: setText(best, exercise.kind, units),
          count: sets.length,
          pr: sets.some((s) => s.prKind !== null),
        }
      : null,
    firstLog: !exercise.lastSession && sets.length === 0,
  };
}

/** "3 sets today", "1 set today". */
export function setsToday(count: number): string {
  return `${count} ${count === 1 ? 'set' : 'sets'} today`;
}

/** "6 exercises", "1 exercise". */
export function exerciseCount(n: number): string {
  return `${n} ${n === 1 ? 'exercise' : 'exercises'}`;
}
