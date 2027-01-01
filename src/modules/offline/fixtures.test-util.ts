// Test fixtures for the offline module (not a test file itself).
import type { ExerciseDto, SetDto, TodayBootstrap } from '@/modules/today/types';

export const DATE = '2026-12-14';

let n = 0;
/** A UUIDv7-shaped id that sorts in creation order. */
export function vid(): string {
  n += 1;
  const hex = n.toString(16).padStart(12, '0');
  return `019b0000-0000-7000-8000-${hex}`;
}

export function exercise(over: Partial<ExerciseDto> = {}): ExerciseDto {
  return {
    id: vid(),
    name: 'Bench press',
    kind: 'weights',
    perDumbbell: false,
    muscle: 'chest',
    subgroup: null,
    catalogKey: null,
    lastSession: null,
    bestByReps: {},
    bestE1rmG: null,
    archived: false,
    ...over,
  };
}

export function setDto(over: Partial<SetDto> & Pick<SetDto, 'exerciseId'>): SetDto {
  return {
    id: vid(),
    date: DATE,
    weightG: 60_000,
    reps: 5,
    prKind: null,
    firstLog: false,
    loggedAt: `${DATE}T10:00:00.000Z`,
    ...over,
  };
}

export function bootstrap(over: Partial<TodayBootstrap> = {}): TodayBootstrap {
  return {
    date: DATE,
    profile: { units: 'kg', timeZone: 'Europe/London', daysPerWeek: 3 },
    splitDays: [],
    ready: null,
    workout: null,
    chosenDayId: null,
    nextUp: { dayId: null, isRest: false, trainAnyway: null },
    trainedToday: false,
    exercises: [],
    todaySets: [],
    banners: { verifyEmail: false, fitbitReconnect: false },
    habits: [],
    week: { start: '2026-12-14', gymDates: [], streakBefore: 0 },
    ...over,
  };
}
