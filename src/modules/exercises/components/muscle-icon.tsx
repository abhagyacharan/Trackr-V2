import type { LucideProps } from 'lucide-react';
import { Dumbbell } from '@/modules/today/components/icons';
import type { Muscle } from '../catalog';

// The six muscle icons, drawn for Trackr in Lucide's style (DESIGN.md "Icons": 24 grid,
// stroke 2, round ends). Paths from docs/design/screens/_app.js (`m-*`); arms is Lucide's
// biceps-flexed. A custom exercise with no muscle shows Lucide's dumbbell.
const PATHS: Record<Muscle, string> = {
  chest:
    'M3 16l2-9c2-1.6 4.5-2.4 7-2.4s5 .8 7 2.4l2 9M6 9.5c1.8 3.2 4.6 3.2 6 .7 1.4 2.5 4.2 2.5 6-.7M12 5v5M7 21l.5-8M17 21l-.5-8',
  back: 'M3 6c3-2 6-2 9-1 3-1 6-1 9 1l-4 8-1 7H8l-1-7ZM12 5v16M8 8.5c1 1 2 1.5 2.5 3M16 8.5c-1 1-2 1.5-2.5 3',
  shoulders:
    'M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 11c1.2-.7 2.6-1 4-1s2.8.3 4 1M8 11a4 4 0 0 0-5 4v3M16 11a4 4 0 0 1 5 4v3M7 15v6M17 15v6',
  arms: 'M12.409 13.017A5 5 0 0 1 22 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 0 1 3 3 2 2 0 0 1-2 2c-1.105 0-1.64-.444-2-1M15 14a5 5 0 0 0-7.584 2M9.964 6.825C8.019 7.977 9.5 13 8 15',
  legs: 'M5 3h6l-.5 9-1 9H7l-1-9ZM13 3h6l-1 9-1 9h-2.5l-1-9ZM7 12h2.5M14.5 12H17',
  core: 'M7 3c1 3 1 6 0 9s-1 6 0 9M17 3c-1 3-1 6 0 9s1 6 0 9M12 6v12M10 7.5h4M10 12h4M10 16.5h4',
};

/** The icon of a muscle group (decorative; the muscle is named in text beside it). */
export function MuscleIcon({
  muscle,
  size = 20,
  className,
}: {
  muscle: Muscle | null;
  size?: number;
  className?: string;
} & Pick<LucideProps, 'className'>) {
  if (!muscle) return <Dumbbell size={size} className={className} />;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={PATHS[muscle]} />
    </svg>
  );
}
