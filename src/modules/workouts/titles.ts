// The names of the activities, one source for the server and the client (spec m8-workouts
// "The name"). Client-safe.
import type { WorkoutKind } from './types';

export const WORKOUT_TITLES: Record<WorkoutKind, string> = {
  weights: 'Weight training',
  running: 'Running',
  walking: 'Walking',
  cycling: 'Cycling',
  swimming: 'Swimming',
  badminton: 'Badminton',
  other: 'Other activity',
};

/**
 * What a workout is called: weight training takes the split day recorded for its date (`dayName`;
 * null when none is, or it is a Rest day), every other kind its own name.
 */
export function workoutTitle(w: { kind: WorkoutKind }, dayName: string | null | undefined): string {
  return (w.kind === 'weights' ? dayName : null) ?? WORKOUT_TITLES[w.kind];
}
