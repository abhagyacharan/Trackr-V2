import { cn } from '@/lib/cn';
import { Dumbbell } from '@/modules/today/components/icons';
import type { Muscle } from '../catalog';

// The six muscle icons are a body map (DESIGN.md "Muscle icons", decisions 2026-12-17):
// one small figure on a 24 grid, the body a faint tint of the current colour and the
// trained muscle filled in full. Paths from docs/design/screens/_app.js (`m-*`). Used on
// exercise rows only; the muscle chips are text. A custom exercise with no muscle shows
// Lucide's dumbbell.
const BODY = [
  'M12 .6a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2Z', // head
  'M7.3 6.1C8.8 5.4 10.4 5.1 12 5.1s3.2.3 4.7 1l-.3 3.6-1 4.3H8.6l-1-4.3Z', // torso
  'M6.9 6.3C5.3 6.8 4.5 8 4.4 9.6l-.5 5c0 .9 1.5 1 1.7.1L7.3 10Z', // left arm
  'M17.1 6.3c1.6.5 2.4 1.7 2.5 3.3l.5 5c0 .9-1.5 1-1.7.1L16.7 10Z', // right arm
  'M8.6 14.4h3.1l-.3 4.4-.4 4.6H9.2l-.5-4.6Z', // left leg
  'M12.3 14.4h3.1l-.1 4.4-.5 4.6h-1.8l-.4-4.6Z', // right leg
].join('');

const HIT: Record<Muscle, string> = {
  chest:
    'M8 7c1.2-.7 2.5-1 3.7-.9V10c-1.4.9-3 .7-3.8-.4ZM16 7c-1.2-.7-2.5-1-3.7-.9V10c1.4.9 3 .7 3.8-.4Z',
  back: 'M7.6 6.5c1.3-.6 2.7-.9 4.1-.9v8.2c-1.3-.4-2.5-1.7-3.3-3.4ZM16.4 6.5c-1.3-.6-2.7-.9-4.1-.9v8.2c1.3-.4 2.5-1.7 3.3-3.4Z',
  shoulders:
    'M6.9 6.3C5.3 6.8 4.5 8 4.4 9.6l2.9.3c.1-1.5.6-2.7 1.6-3.6ZM17.1 6.3c1.6.5 2.4 1.7 2.5 3.3l-2.9.3c-.1-1.5-.6-2.7-1.6-3.6Z',
  arms: 'M4.4 10.1l2.8.3-1.6 4.3c-.2.9-1.7.8-1.7-.1ZM19.6 10.1l-2.8.3 1.6 4.3c.2.9 1.7.8 1.7-.1Z',
  legs: 'M8.6 14.4h3.1l-.3 4.4-.4 4.6H9.2l-.5-4.6ZM12.3 14.4h3.1l-.1 4.4-.5 4.6h-1.8l-.4-4.6Z',
  core: 'M8.9 10.3h6.2l-.6 3.6H9.5Z',
};

/**
 * The icon of a muscle group (decorative; the muscle is named in text beside it). It sits
 * on a `bg-well` tile: the back view draws its spine in the well colour. Drawn in ink (the
 * filled muscle must stand out); the no-muscle dumbbell keeps the tile's muted colour.
 */
export function MuscleIcon({
  muscle,
  size = 20,
  className,
}: {
  muscle: Muscle | null;
  size?: number;
  className?: string;
}) {
  if (!muscle) return <Dumbbell size={size} className={className} />;
  return (
    <svg
      aria-hidden="true"
      data-muscle={muscle}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn('text-ink', className)}
    >
      <path d={BODY} opacity={0.3} />
      <path d={HIT[muscle]} />
      {muscle === 'back' ? (
        <path d="M12 5.6v8.2" fill="none" stroke="var(--well)" strokeWidth={0.8} />
      ) : null}
    </svg>
  );
}
