'use client';

import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { clockTime } from '@/modules/activity/components/format';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { activeMs, needsStillGoing } from '../clock';
import type { WorkoutDto } from '../types';
import { useClock } from './running-clock';

const HOUR_MS = 3_600_000;

/**
 * "Still going?" (3c), asked after 4 hours with no set and no "Keep going": end it at the last
 * set, or now when none is logged. Closing it any other way is "Keep going": it asks again 4
 * hours later. `quiet`: another sheet is open, so it waits.
 */
export function StillGoing({
  workout: w,
  title,
  lastSetAt,
  keptAt,
  timeZone,
  quiet,
  onEnd,
  onKeep,
}: {
  workout: WorkoutDto;
  title: string;
  lastSetAt: string | null;
  keptAt: string | null;
  timeZone: string;
  quiet: boolean;
  /** At the last set (ISO), or now. */
  onEnd: (at?: string) => void;
  onKeep: () => void;
}) {
  const ask = useClock((now) => needsStillGoing(w, lastSetAt, now, keptAt));
  const hours = useClock((now) => String(Math.floor(activeMs(w, now) / HOUR_MS)));
  const last = lastSetAt === null ? null : clockTime(lastSetAt, timeZone);
  const sets =
    last !== null
      ? ` Your last set was at ${last}.`
      : w.kind === 'weights'
        ? ' No set is logged yet.'
        : '';
  return (
    <ResponsiveSheet
      open={ask && !quiet}
      onOpenChange={(open) => (open ? undefined : onKeep())}
      title="Still going?"
    >
      <div>
        <SheetHeader title="Still going?">
          <p>
            {title} has run for {hours} hours.{sets}
          </p>
        </SheetHeader>
        <div className="mt-5 grid gap-2">
          <Button block onClick={() => onEnd(lastSetAt ?? undefined)}>
            {last === null ? 'End it now' : `End it at ${last}`}
          </Button>
          <Button variant="secondary" block onClick={onKeep}>
            Keep going
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
