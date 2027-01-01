// The times of an activity as the summary shows and edits them: the phone's time fields say
// "17:31", the workout keeps instants. Read in the profile's time zone. Pure.
import { TZDate } from '@date-fns/tz';
import { clockTime } from '@/modules/activity/components/format';
import { addDays, todayIn } from '@/modules/today/dates';
import type { WorkoutDto } from '../types';

type Times = { startedAt: string; endedAt: string };

export type EditedTimes =
  { ok: true; changed: boolean; times: Times } | { ok: false; error: string };

/** A finish on the next day is only meant when the activity is at most this long. */
const OVER_MIDNIGHT_MS = 12 * 3_600_000;
/** The phone's clock may be a little behind the one that finished it. */
const AHEAD_MS = 60_000;

const TIME = /^(\d{2}):(\d{2})/;

/** "17:12" on a calendar day, as an instant (ms); a time the clocks skip moves forward. */
function instant(date: string, time: string, timeZone: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [, h, min] = TIME.exec(time)!;
  return new TZDate(y, m - 1, d, Number(h), Number(min), timeZone).getTime();
}

const dayOf = (ms: number, timeZone: string) => todayIn(timeZone, new Date(ms));

/**
 * The instants meant by two typed times. A field left alone keeps its instant, seconds
 * included. A new start is the closest "HH:mm" to the old one (so 00:05 for 23:50 is the next
 * day). A new finish is the first "HH:mm" after the start; when that is the day after, only up to
 * 12 hours later, else it was meant before the start.
 */
export function editedTimes(
  w: Pick<WorkoutDto, 'startedAt'> & { endedAt: string },
  typed: { start: string; end: string },
  timeZone: string,
  nowMs: number,
): EditedTimes {
  if (!TIME.test(typed.start) || !TIME.test(typed.end)) {
    return { ok: false, error: 'Enter both times.' };
  }
  const was = { start: Date.parse(w.startedAt), end: Date.parse(w.endedAt) };
  const sameStart = typed.start === clockTime(w.startedAt, timeZone);
  const sameEnd = typed.end === clockTime(w.endedAt, timeZone);

  let start = was.start;
  if (!sameStart) {
    const day = dayOf(was.start, timeZone);
    start = [-1, 0, 1]
      .map((n) => instant(addDays(day, n), typed.start, timeZone))
      .reduce((a, b) => (Math.abs(b - was.start) < Math.abs(a - was.start) ? b : a));
  }
  let end = was.end;
  if (!sameEnd) {
    const day = dayOf(start, timeZone);
    end = instant(day, typed.end, timeZone);
    if (end <= start) {
      const next = instant(addDays(day, 1), typed.end, timeZone);
      if (next - start <= OVER_MIDNIGHT_MS) end = next;
    }
  }
  if (end <= start) return { ok: false, error: 'The finish has to be after the start.' };
  if (!(sameStart && sameEnd) && end > nowMs + AHEAD_MS) {
    return { ok: false, error: "The finish can't be in the future." };
  }
  return {
    ok: true,
    changed: !(sameStart && sameEnd),
    times: {
      startedAt: sameStart ? w.startedAt : new Date(start).toISOString(),
      endedAt: sameEnd ? w.endedAt : new Date(end).toISOString(),
    },
  };
}

/** The day it finished when that is not the day it started; else null. */
export function finishDay(w: { startedAt: string; endedAt: string }, timeZone: string) {
  const end = dayOf(Date.parse(w.endedAt), timeZone);
  return end === dayOf(Date.parse(w.startedAt), timeZone) ? null : end;
}
