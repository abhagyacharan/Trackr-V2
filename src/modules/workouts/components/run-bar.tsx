'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight } from '@/components/icons';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { Clock, Pause } from '@/modules/activity/components/icons';
import { activeMs, formatClock, isPaused, restMs } from '../clock';
import type { WorkoutDto } from '../types';

// The way back to a running activity, on every tab (screens/_workouts.js runBar): above the tab
// island on the phone with a plain fade behind it (no blur), at the bottom of the panel on desktop.
// Paused is said in words and by its icon.

/** The time now, renewed on each whole second of the workout's clock while it runs. */
function useNow(workout: WorkoutDto): number {
  const [now, setNow] = React.useState(() => Date.now());
  const running = !isPaused(workout);
  React.useEffect(() => {
    let timer: number | undefined;
    const tick = () => {
      window.clearTimeout(timer);
      const t = Date.now();
      setNow(t);
      if (running) timer = window.setTimeout(tick, 1000 - (activeMs(workout, t) % 1000));
    };
    tick();
    // A phone back from sleep is right at once.
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [workout, running]);
  return now;
}

export function RunBar({
  workout,
  title,
  lastSetAt,
}: {
  workout: WorkoutDto;
  title: string;
  lastSetAt: string | null;
}) {
  const now = useNow(workout);
  const paused = isPaused(workout);
  const time = formatClock(activeMs(workout, now));
  const sub = paused
    ? 'Paused'
    : workout.kind === 'weights' && lastSetAt
      ? `Last set ${formatClock(restMs(lastSetAt, now))} ago`
      : 'Running';
  const Icon = paused ? Pause : Clock;
  return (
    <>
      <div
        aria-hidden="true"
        data-run-fade=""
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[calc(var(--z-dock)-1)] h-[calc(100px+var(--row)+var(--space-8)+env(safe-area-inset-bottom))] bg-[linear-gradient(transparent,var(--background)_calc(var(--space-8)+var(--space-4)))] lg:hidden"
      />
      <Link
        href="/activity/now"
        data-run-bar=""
        // what is read on it, in the same words, after where it goes
        aria-label={`Back to ${title}, ${sub}, ${time}`}
        className={cn(
          'fixed inset-x-3 z-[var(--z-dock)] flex min-h-row items-center gap-3 rounded-md bg-act-fill px-3 py-2 text-on-act no-underline',
          'bottom-[calc(max(var(--space-6),env(safe-area-inset-bottom))+var(--dock)+var(--space-2))]',
          // desktop: over the panel's tabs
          'lg:right-auto lg:bottom-[calc(var(--space-6)+var(--tap)*4+var(--space-1)*3+var(--space-4)+var(--space-2))] lg:left-8 lg:w-[336px]',
          FOCUS,
        )}
      >
        <Icon className="shrink-0" />
        <span className="grid min-w-0 flex-1 text-sm">
          {/* the spaces keep the words apart for what reads the text, not the layout */}
          <b className="truncate">{title}</b> <span className="truncate">{sub}</span>
        </span>{' '}
        <span className="font-display text-num-row leading-none font-extrabold whitespace-nowrap tabular-nums">
          {time}
        </span>
        <ChevronRight className="shrink-0" />
      </Link>
    </>
  );
}
