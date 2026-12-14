import type { Muscle } from '@/modules/exercises/catalog';

// Muscle group icons, drawn for Trackr in Lucide's style (the prototypes' m-* icons); arms is
// Lucide's biceps-flexed. No muscle (a custom exercise) shows the dumbbell.
const PATHS: Record<Muscle | 'none', string> = {
  chest:
    'M3 16l2-9c2-1.6 4.5-2.4 7-2.4s5 .8 7 2.4l2 9M6 9.5c1.8 3.2 4.6 3.2 6 .7 1.4 2.5 4.2 2.5 6-.7M12 5v5M7 21l.5-8M17 21l-.5-8',
  back: 'M3 6c3-2 6-2 9-1 3-1 6-1 9 1l-4 8-1 7H8l-1-7ZM12 5v16M8 8.5c1 1 2 1.5 2.5 3M16 8.5c-1 1-2 1.5-2.5 3',
  shoulders:
    'M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 11c1.2-.7 2.6-1 4-1s2.8.3 4 1M8 11a4 4 0 0 0-5 4v3M16 11a4 4 0 0 1 5 4v3M7 15v6M17 15v6',
  arms: 'M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1M15 14a5 5 0 0 0-7.584 2M9.964 6.825C8.019 7.977 9.5 13 8 15',
  legs: 'M5 3h6l-.5 9-1 9H7l-1-9ZM13 3h6l-1 9-1 9h-2.5l-1-9ZM7 12h2.5M14.5 12H17',
  core: 'M7 3c1 3 1 6 0 9s-1 6 0 9M17 3c-1 3-1 6 0 9s1 6 0 9M12 6v12M10 7.5h4M10 12h4M10 16.5h4',
  none: 'M14.4 14.4 9.6 9.6M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829zM21.5 21.5l-1.4-1.4M3.9 3.9 2.5 2.5M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z',
};

export function MuscleIcon({ muscle, size = 20 }: { muscle: Muscle | null; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[muscle ?? 'none']} />
    </svg>
  );
}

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
