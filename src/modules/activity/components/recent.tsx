'use client';

import * as React from 'react';
import Link from 'next/link';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { useWorkouts } from '@/modules/offline/use-workouts';
import { SectionHead, useNoDataFailed } from '@/modules/progress/components/parts';
import { WorkoutRows, WorkoutRowsSkeleton } from '@/modules/workouts/components/workout-row';

// 3a's "Activities": the last three, then Show all (3e).

export function RecentActivities() {
  const id = React.useId();
  const { items, status, retry } = useWorkouts();
  const known = items.length > 0 || (status !== 'loading' && status !== 'error');
  const failed = useNoDataFailed(known, status);
  return (
    <section aria-labelledby={id}>
      <SectionHead id={id} title="Activities">
        {items.length ? (
          <Link
            href="/activity/history"
            className={cn(
              '-my-3 inline-flex min-h-tap items-center rounded-sm px-1 text-sm font-bold text-accent-ink no-underline',
              FOCUS,
            )}
          >
            Show all
          </Link>
        ) : null}
      </SectionHead>
      {items.length ? (
        <WorkoutRows items={items.slice(0, 3)} label="Last activities" />
      ) : known ? (
        <Empty variant="dashed">
          <EmptyTitle>None yet</EmptyTitle>
          <EmptyDescription>
            Start one before you train, and it lands here with your sets and heart rate.
          </EmptyDescription>
        </Empty>
      ) : failed ? (
        <ErrorCard title="Couldn't load your activities" onRetry={retry} />
      ) : (
        <WorkoutRowsSkeleton rows={3} />
      )}
    </section>
  );
}
