'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from '@/components/icons';
import { ShellPanel } from '@/components/shell/shell-panel';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ErrorCard } from '@/components/ui/error-card';
import { FadeIn, SkeletonMark } from '@/components/ui/fade-in';
import { FOCUS } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { Play } from '@/modules/activity/components/icons';
import { useWorkout, useWorkouts } from '@/modules/offline/use-workouts';
import { OfflineBar, useNoDataFailed } from '@/modules/progress/components/parts';
import { formatDay } from '@/modules/today/format-date';
import type { WorkoutRow } from '../types';
import { StartSheet } from './start-sheet';
import { useProfile, WorkoutRows, WorkoutRowsSkeleton } from './workout-row';

// 3e Activities: every finished activity, newest first, by month; older ones load as you scroll
// (20 a page), with a Load more button for those who do not. Deleting happens inside 3d.

/** "December"; another year than today's says which ("December 2025"). */
export function monthTitle(month: string, today: string): string {
  // "Tuesday 1 December" or "Monday 1 December 2025": the words after the day number.
  return formatDay(`${month}-01`, 'long', today).split(' ').slice(2).join(' ');
}

function byMonth(items: readonly WorkoutRow[]): [string, WorkoutRow[]][] {
  const months = new Map<string, WorkoutRow[]>();
  for (const w of items) {
    const key = w.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), w]);
  }
  return [...months];
}

function Months({ items }: { items: readonly WorkoutRow[] }) {
  const { today } = useProfile();
  return byMonth(items).map(([month, rows]) => {
    const name = monthTitle(month, today);
    return (
      <section key={month} className="mt-6 first:mt-0">
        <h2 className="mx-1 mb-2 text-sm font-bold text-muted">{name}</h2>
        <WorkoutRows items={rows} label={name} />
      </section>
    );
  });
}

/** The desktop panel and the phone's back header, with the offline bar under or over them. */
function Frame({ offline, children }: { offline: boolean; children: React.ReactNode }) {
  return (
    <>
      {offline ? <OfflineBar show="desktop" /> : null}
      <ShellPanel>
        <Button asChild variant="ghost" className="-mt-2 -ml-3 self-start">
          <Link href="/activity">
            <ArrowLeft />
            Activity
          </Link>
        </Button>
        <h1 className="mt-3 font-display text-2xl font-black tracking-[.005em] text-ink uppercase">
          Activities
        </h1>
      </ShellPanel>
      <header className="-mx-2 flex min-h-[56px] items-center gap-1 lg:hidden">
        <Link
          href="/activity"
          aria-label="Back to Activity"
          className={cn('grid size-tap shrink-0 place-items-center rounded-full text-ink', FOCUS)}
        >
          <ArrowLeft />
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-display text-xl leading-[1.0625] font-extrabold text-ink uppercase">
          Activities
        </h1>
      </header>
      {offline ? <OfflineBar show="phone" /> : null}
      <div className="mt-2 lg:mt-0 lg:max-w-[680px]">{children}</div>
    </>
  );
}

export function HistorySkeleton() {
  return (
    <Frame offline={false}>
      <SkeletonMark />
      <WorkoutRowsSkeleton rows={7} />
    </Frame>
  );
}

export function HistoryView() {
  const { items, status, loadMore, hasMore, loadingMore, retry } = useWorkouts();
  const { running } = useWorkout();
  const [starting, setStarting] = React.useState(false);
  const offline = status === 'offline';
  const known = items.length > 0 || (status !== 'loading' && status !== 'error');
  const failed = useNoDataFailed(known, status);

  // Older ones load as the end comes into view. A failed load changes nothing here, so it is not
  // tried again by itself.
  const end = React.useRef<HTMLDivElement>(null);
  const count = items.length;
  React.useEffect(() => {
    const el = end.current;
    if (!el || !hasMore || offline || typeof IntersectionObserver === 'undefined') return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { rootMargin: '200px' },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [hasMore, offline, count, loadMore]);

  let body: React.ReactNode;
  if (!known) {
    if (!failed) return <HistorySkeleton />;
    body = <ErrorCard title="Couldn't load your activities" onRetry={retry} />;
  } else if (items.length === 0) {
    body = (
      <Empty>
        <EmptyTitle>No activities yet</EmptyTitle>
        <EmptyDescription>
          Start one before you train. When you finish, it lands here with your sets and heart rate.
        </EmptyDescription>
        {running ? null : (
          <EmptyContent>
            <Button
              variant="act"
              size="sm"
              aria-haspopup="dialog"
              onClick={() => setStarting(true)}
            >
              <Play />
              Start activity
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  } else {
    body = (
      <>
        <Months items={items} />
        {hasMore ? (
          <div ref={end} className="mt-2">
            <Button
              variant="ghost"
              block
              loading={loadingMore}
              disabled={offline}
              onClick={loadMore}
            >
              Load more
            </Button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <FadeIn>
        <Frame offline={offline}>{body}</Frame>
      </FadeIn>
      <StartSheet open={starting} onOpenChange={setStarting} />
    </>
  );
}
