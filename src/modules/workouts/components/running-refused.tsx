'use client';

import { Banner } from '@/components/ui/banner';
import type { UseWorkout } from '@/modules/offline/use-workouts';

/**
 * The server refused the last change to an activity for good, so what shows is what it has: said
 * once, until dismissed. A start from a phone whose clock runs ahead is the likely one.
 */
export function RefusedNote({
  refused,
  onDismiss,
  className,
}: {
  refused: UseWorkout['refused'];
  onDismiss: () => void;
  className?: string;
}) {
  if (!refused) return null;
  return (
    <Banner tone="warning" action={{ label: 'OK', onClick: onDismiss }} className={className}>
      <p>Your last change to an activity wasn&apos;t saved</p>
      <p>
        {refused.error === 'invalid_date'
          ? "This phone's clock seems to be ahead. Check its time, then try again."
          : 'You see it as it was before. Your sets are safe.'}
      </p>
    </Banner>
  );
}
