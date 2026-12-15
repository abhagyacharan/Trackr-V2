'use client';

import * as React from 'react';
import { OfflineNote } from '@/components/ui/offline-note';
import { cn } from '@/lib/cn';

// Small pieces 2a and 2b share (the prototypes' .sec-h, the offline bar, the wait before an
// offline error card).

/** The prototypes' .sec-h h2: display, caps, 22 px. */
export const SEC_H =
  'font-display text-lg leading-[var(--leading-lg)] font-extrabold tracking-[.01em] uppercase';

/** From desktop up, a SEC_H heading becomes the main column's heading (.main-head h2): 40 px, black. */
export const MAIN_LG = 'lg:text-head-desk lg:leading-none lg:font-black lg:tracking-normal';

/** Inside a list: the focus ring drawn inside the row so the list's rounding does not cut it. */
export const ROW_FOCUS =
  'focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus';

/** A section heading with an optional count or action on the right (.sec-h). */
export function SectionHead({
  title,
  id,
  children,
  className,
}: {
  title: string;
  /** The heading's id, for a section's aria-labelledby. */
  id?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3', className)}>
      <h2 id={id} className={SEC_H}>
        {title}
      </h2>
      {children}
    </div>
  );
}

/**
 * The "Offline · showing saved data" bar at the top of the main column, bleeding to its edges
 * (as Today's). `phoneOnly` / `desktopOnly` place it under 2b's phone header or atop desktop.
 */
export function OfflineBar({ show = 'both' }: { show?: 'both' | 'phone' | 'desktop' }) {
  return (
    <OfflineNote
      variant="bar"
      className={cn(
        'sticky top-0 z-[var(--z-sticky)] -mx-4 mb-[14px] w-auto',
        show !== 'phone' &&
          'lg:-mx-[calc(var(--space-12)+var(--space-2))] lg:-mt-[calc(var(--space-8)+var(--space-2))] lg:mb-6 lg:justify-center',
        show === 'both' && '-mt-4',
        show === 'phone' && 'lg:hidden',
        show === 'desktop' && 'hidden lg:flex',
      )}
    />
  );
}

/** Offline with nothing cached yet: the cache gets this long before the error card. */
const OFFLINE_GRACE_MS = 1500;

/**
 * Whether a read with no data has failed for good: at once for a server error, after a short
 * wait when the phone is offline (the cached copy may still be on its way).
 */
export function useNoDataFailed(hasData: boolean, status: string): boolean {
  const [graceOver, setGraceOver] = React.useState(false);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const waiting = !hasData && (status === 'error' || status === 'offline') && offline;
  React.useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setGraceOver(true), OFFLINE_GRACE_MS);
    return () => clearTimeout(t);
  }, [waiting]);
  if (hasData) return false;
  if (status === 'error' || status === 'offline') return offline ? graceOver : true;
  return false;
}
