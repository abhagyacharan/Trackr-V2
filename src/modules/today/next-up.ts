import { daysBetween } from './dates';

// Next up (architecture.md "Rules the code implements", flows/01-today-log.md "Rotation" and
// "Rest entries"). Pure: the server builds TodayBootstrap.nextUp with it and the client can
// run it again on its cache.

export type NextUpDay = { id: string; isRest: boolean };

export type NextUpInput = {
  /** The date being shown (floating, YYYY-MM-DD). */
  date: string;
  /** The split's days in rotation order (by position). */
  days: readonly NextUpDay[];
  /** `workout_day.split_day_id` for `date`: the day chosen (or trained) that date. */
  chosenDayId: string | null;
  /** At least one set is logged on `date`. */
  trainedToday: boolean;
  /** The latest workout_day before `date` that has sets and a split day; null = no history. */
  last: { date: string; splitDayId: string } | null;
};

export type NextUp = {
  /** The day to show: a training day, or the Rest entry. */
  dayId: string;
  isRest: boolean;
  /** On a Rest entry: the next training day after it (the "Train anyway" day), else null. */
  trainAnyway: string | null;
};

/** The first training day after index `i` (wrapping), or null when every day is Rest. */
function nextTraining(days: readonly NextUpDay[], i: number): string | null {
  for (let k = 1; k <= days.length; k++) {
    const d = days[(i + k) % days.length];
    if (!d.isRest) return d.id;
  }
  return null;
}

function at(days: readonly NextUpDay[], i: number): NextUp {
  const d = days[i];
  return { dayId: d.id, isRest: d.isRest, trainAnyway: d.isRest ? nextTraining(days, i) : null };
}

/**
 * The day Today shows for `input.date`, or null when there is no split.
 * 1. A chosen day for the date wins (this is also the trained-today lock: logging a set records
 *    the day on the date's workout_day, so the day trained keeps showing).
 * 2. No usable history: the split's first entry.
 * 3. Otherwise the entry after the last trained day (wrapping). Each Rest entry is taken by a
 *    full calendar day without training: trained Monday → Tuesday shows Rest, Wednesday skips
 *    it. Rest entries in a row each take one day.
 * 4. Trained on the date while it shows Rest: the rest is skipped, so the Train anyway day shows.
 */
export function nextUp(input: NextUpInput): NextUp | null {
  const { days } = input;
  if (days.length === 0) return null;

  const chosen = input.chosenDayId ? days.findIndex((d) => d.id === input.chosenDayId) : -1;
  if (chosen >= 0) return at(days, chosen);

  const lastIdx = input.last ? days.findIndex((d) => d.id === input.last!.splitDayId) : -1;
  let i = lastIdx >= 0 ? (lastIdx + 1) % days.length : 0;

  if (lastIdx >= 0) {
    // Full calendar days passed since the last training day, each one takes a Rest entry.
    let restDays = daysBetween(input.last!.date, input.date) - 1;
    for (let guard = 0; days[i].isRest && restDays > 0 && guard < days.length; guard++) {
      i = (i + 1) % days.length;
      restDays -= 1;
    }
  }

  const result = at(days, i);
  if (result.isRest && input.trainedToday && result.trainAnyway) {
    return at(
      days,
      days.findIndex((d) => d.id === result.trainAnyway),
    );
  }
  return result;
}

/**
 * The split day to record on a new workout_day when the first set of a date is logged without
 * a chosen day: next up, or its Train anyway day when next up is Rest. Null with no split or
 * an all-Rest split.
 */
export function dayToRecord(
  input: Omit<NextUpInput, 'chosenDayId' | 'trainedToday'>,
): string | null {
  const r = nextUp({ ...input, chosenDayId: null, trainedToday: true });
  if (!r) return null;
  return r.isRest ? r.trainAnyway : r.dayId;
}
