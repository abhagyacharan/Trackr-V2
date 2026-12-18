// Progress, streak, habits and exercise-list DTOs (spec m2-progress-habits "Frozen contracts").
// Fields may be added; never renamed or removed.
import type { LiftInsightsDto } from '@/modules/insights/types';
import type { ExerciseKind, Muscle, Subgroup } from '@/modules/exercises/catalog';
import type { Units } from '@/modules/lifts/units';
import type { SetDto } from '@/modules/today/types';

/** The weekly streak (src/modules/progress/streak.ts), ISO weeks from Monday in the profile tz. */
export type StreakDto = {
  /** Met weeks in a row, ending last week, plus 1 when this week is already met. */
  weeks: number;
  /** Gym days a week that count (profile.days_per_week). */
  target: number;
  thisWeek: {
    /** This week's Monday, YYYY-MM-DD. */
    start: string;
    /** Gym days so far this week. */
    done: number;
    /** Mon..Sun: a gym day or not. */
    days: boolean[];
    /** 0 (Monday) .. 6 (Sunday): today's place in `days`. */
    todayIndex: number;
  };
  /** The 7 weeks before this one (oldest first), then this week as 'now'. */
  last8: { start: string; state: 'met' | 'missed' | 'now' }[];
};

/** This ISO week as Today needs it to draw (and offline, redraw) the streak. */
export type WeekDto = {
  /** This ISO week's Monday, YYYY-MM-DD. */
  start: string;
  /** Gym days in this week, sorted, unique. */
  gymDates: string[];
  /** Met weeks in a row ending last week (this week not counted). */
  streakBefore: number;
};

export type Metric = 'e1rm' | 'reps';

export type LiftSummaryDto = {
  id: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  metric: Metric;
  /** Grams (e1rm) or reps; null when no set counts for the metric (e.g. e1RM, every set over 12 reps). */
  best: number | null;
  /** Best in the last 4 weeks minus the best in the 4 before; 'new' if none before; null if none in the last 4. */
  change: { delta: number } | 'new' | null;
  /** Best per logged day, the last ≤ 8 logged days, oldest first. */
  spark: number[];
  lastPrDate: string | null;
  lastLogged: string;
  prCount: number;
  /** M7: the last PR date of a stalled lift (2a "no PR since 16 Nov"); null when not stalled. */
  stalledSince: string | null;
};

export type ProgressDto = {
  profile: { units: Units; timeZone: string };
  streak: StreakDto;
  month: { gymDays: number; prs: number };
  habitsWeek: { id: string; name: string; last7: boolean[] /* oldest first, today last */ }[];
  /** Every lift logged, newest lastLogged first. */
  lifts: LiftSummaryDto[];
  /** today − 90 days: lifts last logged on or after it are "recent". */
  recentCutoff: string;
};

export type LiftRange = '3m' | '1y' | 'all';

export type LiftDto = {
  profile: { units: Units };
  exercise: {
    id: string;
    name: string;
    kind: ExerciseKind;
    perDumbbell: boolean;
    muscle: Muscle | null;
    subgroup: Subgroup | null;
  };
  metric: Metric;
  range: LiftRange;
  points: { date: string; value: number; pr: boolean }[];
  best: { value: number; date: string } | null;
  bestByReps: {
    reps: number | '13+';
    weightG: number;
    date: string;
    /** The set's actual rep count: equals `reps` for 1–12, e.g. 15 on the 13+ row. */
    repsDone: number;
  }[];
  /** Newest day first. */
  history: { date: string; sets: SetDto[]; bestSetId: string }[];
  nextCursor: string | null;
  /** M7 notes on 2b (spec m7-insights §2–§3), from all of the lift's sets whatever the range. */
  insights: LiftInsightsDto;
};

export type HabitDto = {
  id: string;
  name: string;
  position: number;
  archived: boolean;
  /** The last 7 days ending today in the profile tz, oldest first: ticked or not. */
  last7: boolean[];
};

/** 4d's two lists (getHabits and every habit action return it). */
export type HabitLists = { active: HabitDto[]; archived: HabitDto[] };

export type HabitTodayDto = {
  id: string;
  name: string;
  position: number;
  /** Ticked on the bootstrap's date. */
  doneToday: boolean;
};

export type ExerciseListItem = {
  id: string;
  name: string;
  kind: ExerciseKind;
  perDumbbell: boolean;
  muscle: Muscle | null;
  /** A subgroup of `muscle`; null: Other. */
  subgroup: Subgroup | null;
  /** Distinct dates with sets. */
  daysLogged: number;
  /** Latest date with sets; null if never logged. */
  lastLogged: string | null;
  archived: boolean;
};
