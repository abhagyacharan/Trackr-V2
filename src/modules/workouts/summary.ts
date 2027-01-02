// The words and rows of a workout's summary (spec m8-workouts "How it went", screen 3d). Fixed
// rules, no score, no medical words. Pure.
//
// A reason is a list of text parts, in order; the UI sets the `strong` ones bold and prints them
// one after the other (the spaces are in the text).
import { durationShort, durationSpoken } from '@/modules/activity/components/format';
import type { ReadyDto, ReadyMetric } from '@/modules/insights/types';
import { G_PER_LB, type Units } from '@/modules/lifts/units';
import { formatDay } from '@/modules/today/format-date';
import { bestSet, setText } from '@/modules/today/summary';
import type { ExerciseDto, SetDto } from '@/modules/today/types';
import { pausedMs } from './clock';
import { isCountedPr } from './local';
import { heartParts } from './steady-cardio';
import { WORKOUT_TITLES } from './titles';
import type { Pause, WorkoutKind, WorkoutRow, WorkoutSummary } from './types';

export type ReasonPart = { text: string; strong?: true };
export type Reason = ReasonPart[];

export type WentTone = 'better' | 'lighter' | 'same' | 'first' | 'plain';
export type Went = { tone: WentTone; title: string; reasons: Reason[] };

/**
 * `previousUnknown`: made on the phone without knowing the earlier workouts (local.ts), so
 * `previous: null` does not mean there is none.
 */
export type SummaryInput = WorkoutSummary & { previousUnknown?: boolean };

const MAX_REASONS = 3;
/** Total weight this many per cent up or down (or more) is stronger or lighter. */
const PCT = 5;

const b = (text: string): ReasonPart => ({ text, strong: true });
const t = (text: string): ReasonPart => ({ text });

/** What one of a kind is called in a sentence ("than your last run"). */
const NOUN: Record<Exclude<WorkoutKind, 'weights'>, string> = {
  running: 'run',
  walking: 'walk',
  cycling: 'ride',
  swimming: 'swim',
  badminton: 'badminton session',
  other: 'activity of this kind',
};

/** Called by more than its kind: a split day, or the user's own name. */
const isNamed = (w: WorkoutRow): boolean => w.title !== WORKOUT_TITLES[w.kind];

const nounOf = (w: WorkoutRow): string =>
  isNamed(w) ? w.title : w.kind === 'weights' ? 'weight training session' : NOUN[w.kind];

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const minutes = (ms: number) => Math.round(ms / 60_000);

const inUnits = (g: number, units: Units) => Math.round(g / (units === 'kg' ? 1000 : G_PER_LB));

/** A total in grams as the summary shows it, without the unit: "3,605". */
export function formatTotal(g: number, units: Units): string {
  return inUnits(g, units).toLocaleString('en-GB');
}

// Names of people and places keep their capital inside a sentence.
const PROPER = new Set(
  (
    'Arnold Bayesian Bulgarian Cossack Jefferson Kroc Larsen Meadows Nordic Pallof Pendlay ' +
    'Romanian Russian Smith Spoto Svend Turkish Zercher Zottman'
  ).split(' '),
);

/** An exercise's name inside a sentence: "incline dumbbell press", "Romanian deadlift", "T-bar row". */
function inSentence(name: string): string {
  const first = name.split(' ')[0];
  return /^\p{Lu}\p{Ll}/u.test(first) && !PROPER.has(first)
    ? first.toLowerCase() + name.slice(first.length)
    : name;
}

/** "1 PR: incline dumbbell press, 20 × 6"; the best PR set of each of two lifts at most. */
function prReason(s: SummaryInput, units: Units): Reason | null {
  if (s.workout.prs === 0) return null;
  const named = liftRows(s).flatMap((r) => {
    const best = bestSet(r.sets.filter(isCountedPr));
    return best ? [`${inSentence(r.name)}, ${setText(best, r.exercise.kind, units)}`] : [];
  });
  const count = plural(s.workout.prs, 'PR');
  if (named.length === 0) return [b(count)];
  const more = named.length > 2 ? ` and ${plural(named.length - 2, 'more lift')}` : '';
  return [b(`${count}:`), t(` ${named.slice(0, 2).join('; ')}${more}`)];
}

/** How many lifts were logged for the first time: they have nothing to beat yet, so no PR. */
export const newLifts = (s: Pick<WorkoutSummary, 'sets' | 'exercises'>): number =>
  liftRows(s).filter((r) => r.sets.every((x) => x.firstLog)).length;

/** "6 new lifts. Next time, each has a number to beat". */
function newLiftsReason(s: SummaryInput): Reason | null {
  const n = newLifts(s);
  if (n === 0) return null;
  return [
    b(`${plural(n, 'new lift')}.`),
    t(` Next time, ${n === 1 ? 'it' : 'each'} has a number to beat`),
  ];
}

/** "15 minutes of steady cardio after your sets, 146 bpm on average". */
function cardioReason(s: SummaryInput): Reason | null {
  const cardio = heartParts(s)?.cardio;
  if (!cardio) return null;
  return [
    b(`${durationSpoken(minutes(cardio.to - cardio.from))} of steady cardio`),
    t(` after your sets, ${cardio.avg} bpm on average`),
  ];
}

/** "225 kg more in total than Mon 30 Nov, in 4 minutes less". */
function totalReason(now: WorkoutRow, prev: WorkoutRow, units: Units): Reason {
  const day = formatDay(prev.date, 'short', now.date);
  const sets = now.sets - prev.sets;
  const mins = minutes(now.activeMs) - minutes(prev.activeMs);
  const inTime = mins
    ? `, in ${plural(Math.abs(mins), 'minute')} ${mins > 0 ? 'more' : 'less'}`
    : '';
  const withSets = sets
    ? `, with ${plural(Math.abs(sets), 'set')} ${sets > 0 ? 'more' : 'fewer'}`
    : '';

  // Only bodyweight both times: there is no weight to compare.
  if (now.totalG === 0 && prev.totalG === 0) {
    return sets
      ? [
          b(`${plural(Math.abs(sets), 'set')} ${sets > 0 ? 'more' : 'fewer'}`),
          t(` than ${day}${inTime}`),
        ]
      : [b('The same number of sets'), t(` as ${day}${inTime}`)];
  }
  // The difference of the numbers as shown, so it agrees with them.
  const diff = inUnits(now.totalG, units) - inUnits(prev.totalG, units);
  if (diff === 0) return [b('The same total'), t(` as ${day}${withSets || inTime}`)];
  const amount = `${Math.abs(diff).toLocaleString('en-GB')} ${units}`;
  return diff > 0
    ? [b(`${amount} more`), t(` in total than ${day}${inTime}`)]
    : [b(`${amount} less`), t(` in total than ${day}${withSets || inTime}`)];
}

/** Every lift done before kept (or beat) the weight of its last best set. */
function keptWeights(s: SummaryInput): boolean {
  const before = liftRows(s).filter((r) => r.last !== null);
  return before.length > 0 && before.every((r) => r.best.weightG >= r.last!.best.weightG);
}

const metricText = (m: ReadyMetric, v: number): string =>
  m.key === 'sleep'
    ? `${durationShort(v)} asleep`
    : m.key === 'hrv'
      ? `HRV ${Math.round(v)} ms`
      : `resting heart rate ${Math.round(v)}`;

/**
 * "You came in at your normal: 7 h 12 asleep, resting heart rate 58", or the first number that
 * moved it: "You came in below your normal: 5 h 40 asleep, your normal is 7 h 10". Nothing while
 * Ready is waiting or learning, or when no number could be compared.
 */
function readyReason(ready: ReadyDto | null): Reason | null {
  if (ready?.state !== 'ready') return null;
  const counted = ready.metrics.filter((m) => m.side !== null && m.today !== null);
  if (ready.word === 'normal') {
    // Sleep and resting heart rate; HRV only when it is all there is.
    const main = counted.filter((m) => m.key !== 'hrv');
    const shown = (main.length ? main : counted).map((m) => metricText(m, m.today!));
    return shown.length
      ? [t('You came in '), b('at your normal'), t(`: ${shown.join(', ')}`)]
      : null;
  }
  const m = counted.find((x) => x.side === (ready.word === 'well' ? 'better' : 'worse'));
  if (!m || m.normal === null) return null;
  const normal = m.key === 'sleep' ? durationShort(m.normal) : Math.round(m.normal);
  return [
    t('You came in '),
    b(ready.word === 'well' ? 'well rested' : 'below your normal'),
    t(`: ${metricText(m, m.today!)}, your normal is ${normal}`),
  ];
}

const lengthText = (w: WorkoutRow): string => {
  const m = minutes(w.activeMs);
  return m ? durationSpoken(m) : 'Less than a minute';
};

/** What was done, inside a sentence: "running", "Push", "weight training". */
const activityWord = (w: WorkoutRow): string =>
  isNamed(w) ? w.title : w.kind === 'other' ? 'activity' : w.title.toLowerCase();

/** "32 minutes of running", "1 hour 4 minutes of Push". */
const lengthTitle = (w: WorkoutRow): string => `${lengthText(w)} of ${activityWord(w)}`;

/** "4 minutes longer than your last run, Fri 27 Nov". */
function lengthReason(now: WorkoutRow, prev: WorkoutRow): Reason {
  const last = `your last ${nounOf(now)}, ${formatDay(prev.date, 'short', now.date)}`;
  const diff = minutes(now.activeMs) - minutes(prev.activeMs);
  if (diff === 0) return [b('The same length'), t(` as ${last}`)];
  return [
    b(`${durationSpoken(Math.abs(diff))} ${diff > 0 ? 'longer' : 'shorter'}`),
    t(` than ${last}`),
  ];
}

/**
 * How it went, by the spec's rules (first match): no earlier one of the same kind and name:
 * `first`; a PR or the total up 5 % or more: `better`; down 5 % or more: `lighter`; else
 * `same`; other kinds: `plain`, the length and the difference. Under it at most three reasons:
 * the PRs (else the new lifts), the comparison, steady cardio after the sets, then that morning's
 * Ready.
 * Weights with no set logged, now or last time: `plain`, there is nothing to compare.
 * The comparison multiplies, so a previous total of 0 never divides: any weight after none is
 * up, none after none is the same.
 */
export function howItWent(summary: SummaryInput, opts: { units?: Units } = {}): Went {
  const units = opts.units ?? 'kg';
  const { workout: w, previous: prev } = summary;
  const weights = w.kind === 'weights';
  const noun = nounOf(w);
  const went = (tone: WentTone, title: string, ...reasons: (Reason | null)[]): Went => ({
    tone,
    title,
    reasons: reasons.filter((r) => r !== null).slice(0, MAX_REASONS),
  });
  const news = weights ? newLiftsReason(summary) : null;
  const prs = weights ? (prReason(summary, units) ?? news) : null;
  const cardio = cardioReason(summary);
  const ready = readyReason(summary.ready);

  if (!prev) {
    if (summary.previousUnknown) return went('plain', lengthTitle(w), prs, cardio, ready);
    const length: Reason | null = weights ? null : [b(lengthText(w)), t(` of ${activityWord(w)}`)];
    // The new lifts say it already.
    const next: Reason | null =
      prs !== null && prs === news ? null : [t('Next time, this compares the two sessions')];
    return went('first', `Your first timed ${noun}`, prs ?? length, next, cardio, ready);
  }
  if (!weights) return went('plain', lengthTitle(w), lengthReason(w, prev), ready);

  if (w.sets === 0) return went('plain', lengthTitle(w), [b('No sets logged')], ready);
  if (prev.sets === 0) return went('plain', lengthTitle(w), prs, cardio, ready);

  const total = totalReason(w, prev, units);
  const up = w.totalG > prev.totalG && w.totalG * 100 >= prev.totalG * (100 + PCT);
  const down = w.totalG < prev.totalG && w.totalG * 100 <= prev.totalG * (100 - PCT);
  if (w.prs > 0 || up) {
    return went('better', `Stronger than your last ${noun}`, prs, total, cardio, ready);
  }
  if (down) {
    const kept = keptWeights(summary) ? [t('No lift went below its last weight')] : null;
    return went('lighter', `Lighter than your last ${noun}`, total, kept, cardio, ready);
  }
  return went('same', `About the same as your last ${noun}`, total, news, cardio, ready);
}

export type LiftRow = {
  exercise: ExerciseDto;
  name: string;
  /** The heaviest set, then most reps: text with setText(best, exercise.kind, units). */
  best: SetDto;
  /** Number of sets. */
  count: number;
  /** The last session before this one; null: first log. Its text as `best`. */
  last: { date: string; best: SetDto } | null;
  /** Beat something: never on the lift's first day. */
  pr: boolean;
  /** In logged order. */
  sets: SetDto[];
};

/** The Lifts list: one row per exercise, in the order they were first logged. */
export function liftRows(summary: Pick<WorkoutSummary, 'sets' | 'exercises'>): LiftRow[] {
  const byId = new Map(summary.exercises.map((e) => [e.id, e]));
  return [...new Set(summary.sets.map((s) => s.exerciseId))].flatMap((id) => {
    const exercise = byId.get(id);
    const sets = summary.sets.filter((s) => s.exerciseId === id);
    const best = bestSet(sets);
    if (!exercise || !best) return [];
    const lastBest = exercise.lastSession ? bestSet(exercise.lastSession.sets) : null;
    return [
      {
        exercise,
        name: exercise.name,
        best,
        count: sets.length,
        last: lastBest ? { date: exercise.lastSession!.date, best: lastBest } : null,
        pr: sets.some(isCountedPr),
        sets,
      },
    ];
  });
}

/** The mean time between one set and the next, pauses left out; null under two sets. */
export function averageRestMs(
  sets: readonly Pick<SetDto, 'loggedAt'>[],
  pauses: readonly Pause[],
): number | null {
  if (sets.length < 2) return null;
  const at = sets.map((s) => Date.parse(s.loggedAt));
  const from = Math.min(...at);
  const to = Math.max(...at);
  return (to - from - pausedMs(pauses, from, to)) / (sets.length - 1);
}
