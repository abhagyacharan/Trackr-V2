'use client';

import * as React from 'react';
import type { Units } from '@/modules/lifts/units';
import { useOfflineEngine } from '@/modules/offline/provider';
import { useToday } from '@/modules/offline/use-today';
import { workoutRows } from '@/modules/today/summary';
import type { ExerciseDto, SetDto, TodayBootstrap } from '@/modules/today/types';
import { knownSets, setIsInside, totalsOf } from '../local';
import type { WorkoutDto } from '../types';

const noSubscribe = () => () => {};

/** The user's units; null until something cached or fetched says them. */
export function useUnits(today: string): Units | null {
  const engine = useOfflineEngine();
  const { data } = useToday(today);
  // Offline just after midnight today has no copy yet: another day's says it too. Through the store
  // hook, so the first render in the browser is the server's (nothing known), however fast the
  // phone's own copy was read.
  const cached = React.useSyncExternalStore(
    engine ? engine.subscribe : noSubscribe,
    () => engine?.cachedDays()[0]?.profile.units ?? null,
    () => null,
  );
  return data?.profile.units ?? cached;
}

/**
 * The day whose lifts 3c lists: the one the workout started on (after midnight it is still Push),
 * with today's sets added when that is another day.
 */
export function trainingDay(
  start: TodayBootstrap | null,
  now: TodayBootstrap | null,
): TodayBootstrap | null {
  if (!start || !now || start.date === now.date) return start ?? now;
  const have = new Set(start.exercises.map((e) => e.id));
  return {
    ...start,
    exercises: [...start.exercises, ...now.exercises.filter((e) => !have.has(e.id))],
    todaySets: [...start.todaySets, ...now.todaySets],
  };
}

export type Training = {
  day: TodayBootstrap | null;
  rows: ReturnType<typeof workoutRows>;
  /** Sets logged inside the workout so far, and their weight as the summary counts it. */
  sets: number;
  totalG: number;
  /** The last of them and its exercise (null when that is not known here). */
  last: { set: SetDto; exercise: ExerciseDto | null } | null;
};

/** What 3c shows of a running workout, from what is on this device. */
export function useTraining(w: WorkoutDto, today: string): Training {
  const engine = useOfflineEngine();
  const start = useToday(w.date).data;
  const now = useToday(today).data;
  const revision = React.useSyncExternalStore(
    engine ? engine.subscribe : noSubscribe,
    () => engine?.revision ?? 0,
    () => 0,
  );
  return React.useMemo(() => {
    void revision; // the engine's sets change with it
    const day = trainingDay(start, now);
    const src = engine?.workouts.source();
    const exercises = new Map(
      [...(src?.boots ?? []).flatMap((b) => b.exercises), ...(day?.exercises ?? [])].map((e) => [
        e.id,
        e,
      ]),
    );
    const inside = src ? knownSets(src.boots, src.mutations).filter((s) => setIsInside(w, s)) : [];
    const set = inside.at(-1);
    return {
      day,
      rows: day ? workoutRows(day) : [],
      ...totalsOf(inside, exercises),
      last: set ? { set, exercise: exercises.get(set.exerciseId) ?? null } : null,
    };
  }, [engine, revision, start, now, w]);
}
