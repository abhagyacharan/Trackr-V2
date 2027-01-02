// Rename (3c and 3d): what the sheet offers, what a choice does to the split, and the words that
// say so (decisions 2027-01-02). The split says what is planned; the name says what was done. Pure.
import type { SplitDayDto } from '@/modules/today/types';
import { sameTitle, WORKOUT_TITLES } from './titles';
import type { WorkoutKind } from './types';

/** Offered next to the split's days: the usual session outside a split. */
export const FULL_BODY = 'Full body';

type Day = Pick<SplitDayDto, 'id' | 'name' | 'isRest' | 'lastTrained' | 'trainedBefore'>;

/** One line, no spaces around it, as the server takes it. */
export const cleanName = (typed: string): string =>
  typed
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The chips: each training day of the split once, in its order, then Full body. */
export function nameChoices(days: readonly Day[]): string[] {
  const out: string[] = [];
  for (const name of [...days.filter((d) => !d.isRest).map((d) => d.name), FULL_BODY]) {
    if (!out.some((n) => sameTitle(n, name))) out.push(name);
  }
  return out;
}

export type RenameInput = {
  kind: WorkoutKind;
  /** What it is called now. */
  title: string;
  /** Floating date of the session. */
  date: string;
  /** The split in rotation order, `lastTrained` as of today. */
  days: readonly Day[];
  /** Another session of the date is named by the split: that day is not touched. */
  sharesDay: boolean;
  /** The choice; '' (other kinds only): back to the kind's own name. */
  name: string;
};

export type Renamed = {
  /** What goes to the server; null: no name of its own. */
  name: string | null;
  /** The split day the date now counts as, null for none; left out: not touched. */
  splitDayId?: string | null;
  /** What it will be called. */
  title: string;
  /** The live line in the sheet. */
  note: string;
  /** The toast after saving. */
  toast: string;
};

/** The training day after index `i` (wrapping), or null when every day is Rest. */
function trainingAfter(days: readonly Day[], i: number): Day | null {
  for (let k = 1; k <= days.length; k++) {
    const d = days[(i + k) % days.length];
    if (!d.isRest) return d;
  }
  return null;
}

/**
 * Next up once the date counts as no split day, as next-up.ts works it out: the one after the last
 * day trained before it, else the split's first. A copy from before `trainedBefore` existed does not
 * know when this day was done before: then the day it was planned as, as next up had it.
 */
function nextWithout(input: RenameInput, now: Day | undefined): Day | null {
  const { days, date } = input;
  let last = -1;
  let lastDate = '';
  for (const [i, d] of days.entries()) {
    const done = d.lastTrained === date ? d.trainedBefore : d.lastTrained;
    if (done && done < date && done > lastDate) [last, lastDate] = [i, done];
  }
  if (last >= 0) return trainingAfter(days, last);
  return (now?.trainedBefore === undefined ? now : null) ?? trainingAfter(days, -1);
}

export function renameTo(input: RenameInput): Renamed {
  const { kind, days, date } = input;
  if (kind !== 'weights') {
    const title = input.name || WORKOUT_TITLES[kind];
    return {
      name: input.name || null,
      title,
      note: `Compared with your other ${title} activities from now on.`,
      toast: `Renamed to ${title}`,
    };
  }

  const training = (name: string) => days.find((d) => !d.isRest && sameTitle(d.name, name));
  const now = training(input.title);
  const to = training(input.name);
  const title = to?.name ?? input.name;
  const compared = `Compared with your other ${title} sessions.`;
  if (input.sharesDay || days.length === 0) {
    return { name: title, title, note: compared, toast: `Renamed to ${title}` };
  }

  // A later day was trained since: next up follows that one, whatever this is called.
  const later = days.some((d) => d.lastTrained !== null && d.lastTrained > date);
  const next = later ? null : to ? trainingAfter(days, days.indexOf(to)) : nextWithout(input, now);
  let note: string;
  if (to && to === now) {
    note = next ? `From your split. ${next.name} is next.` : 'From your split.';
  } else if (to) {
    note = `Counts as ${to.name} in your split${next ? `, so ${next.name} is next` : ''}. ${compared}`;
  } else {
    const stays = !now || next === now ? 'stays' : 'is';
    note = next ? `${next.name} ${stays} next in your split. ${compared}` : compared;
  }
  return {
    name: title,
    splitDayId: to?.id ?? null,
    title,
    note,
    toast: `Renamed to ${title}${next ? `. ${next.name} is next` : ''}`,
  };
}
