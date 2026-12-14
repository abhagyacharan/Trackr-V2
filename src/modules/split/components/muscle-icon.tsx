import type { Muscle } from '@/modules/exercises/catalog';

// The one MuscleIcon lives with the exercises (1d, 1e); the split editor uses the same.
export { MuscleIcon } from '@/modules/exercises/components/muscle-icon';

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "chest · per dumbbell", "No muscle group · bodyweight": the sub line of an exercise row. */
export function exerciseSub(e: {
  muscle: Muscle | null;
  kind: 'weights' | 'bodyweight';
  perDumbbell: boolean;
}): string {
  const type = e.kind === 'bodyweight' ? 'bodyweight' : e.perDumbbell ? 'per dumbbell' : 'weights';
  return `${e.muscle ? cap(e.muscle) : 'No muscle group'} · ${type}`;
}
