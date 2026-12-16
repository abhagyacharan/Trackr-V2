'use client';

import * as React from 'react';
import Link from 'next/link';
import { Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from '@/components/ui/empty';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { HabitTile } from '@/modules/habits/components/habit-tile';
import type { HabitTodayDto } from '@/modules/progress/types';
import { SheetHeader } from './components/sheet-header';

const H2 =
  'font-display text-lg leading-[var(--leading-lg)] font-extrabold tracking-[.01em] uppercase';
/** The grid on 1a shows this many habits; the rest are behind "Show all". */
export const HABITS_ON_TODAY = 4;
const HABITS_HREF = '/settings/habits';

/**
 * The Habits block of 1a: the heading (with "Show all N" beside it past four), the 2×2 grid of
 * the first four active habits as checkbox tiles, or the empty state that leads to 4d. Ticks go
 * through the offline client, so they work with no signal; `pending` is the number of writes
 * still waiting to sync. "Show all" opens a sheet with every habit in one column (spec Q4).
 * Rendered twice (phone and desktop panel): only the visible copy takes part.
 */
export function HabitsArea({
  habits,
  pending,
  onTick,
}: {
  habits: HabitTodayDto[];
  pending: number;
  onTick: (habitId: string, done: boolean) => void;
}) {
  const [all, setAll] = React.useState(false);
  // Habits ticked or unticked with no signal, for the screen-reader note until they sync.
  const [offlineIds, setOfflineIds] = React.useState<ReadonlySet<string>>(new Set());
  // ...forgotten once the queue empties (pending goes back to 0).
  const [seenPending, setSeenPending] = React.useState(pending);
  if (seenPending !== pending) {
    setSeenPending(pending);
    if (pending === 0) setOfflineIds(new Set());
  }

  const tick = (id: string, done: boolean) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOfflineIds((s) => new Set(s).add(id));
    }
    onTick(id, done);
  };

  if (habits.length === 0) {
    return (
      <>
        <div className="mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3">
          <h2 className={H2}>Habits</h2>
        </div>
        <Empty variant="dashed">
          <EmptyTitle>No habits yet</EmptyTitle>
          <EmptyDescription>
            Creatine, protein, water: tick them off here each day.
          </EmptyDescription>
          <EmptyContent>
            <Button asChild variant="secondary" size="sm">
              <Link href={HABITS_HREF}>
                <Plus />
                Add a habit
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </>
    );
  }

  const tile = (h: HabitTodayDto, className?: string) => (
    <HabitTile
      key={h.id}
      name={h.name}
      done={h.doneToday}
      saved={offlineIds.has(h.id)}
      onToggle={(done) => tick(h.id, done)}
      className={className}
    />
  );

  return (
    <>
      <div className="mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3">
        <h2 className={H2}>Habits</h2>
        {habits.length > HABITS_ON_TODAY ? (
          <Button
            variant="link"
            size="sm"
            className="-my-3 -mr-2 min-h-tap"
            aria-haspopup="dialog"
            onClick={() => setAll(true)}
          >
            Show all {habits.length}
          </Button>
        ) : null}
      </div>
      <div role="group" aria-label="Habits today" className="grid grid-cols-2 gap-2">
        {habits.slice(0, HABITS_ON_TODAY).map((h) => tile(h))}
      </div>

      <ResponsiveSheet open={all} onOpenChange={setAll} title="Habits">
        <SheetHeader title="Habits" action="Done" onAction={() => setAll(false)}>
          {habits.length} active
        </SheetHeader>
        <div role="group" aria-label="All habits today" className="mt-4 grid gap-2">
          {habits.map((h) => tile(h, 'bg-well'))}
        </div>
        <Button asChild variant="secondary" block className="mt-4">
          <Link href={HABITS_HREF}>Edit habits</Link>
        </Button>
      </ResponsiveSheet>
    </>
  );
}
