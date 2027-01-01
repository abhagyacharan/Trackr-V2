'use client';

import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { clockTime, weekdayName } from '@/modules/activity/components/format';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { todayIn } from '@/modules/today/dates';
import { activeMs, needsStillGoing } from '../clock';
import type { WorkoutDto } from '../types';
import { useClock } from './running-clock';

const HOUR_MS = 3_600_000;
const dayOf = (iso: string, timeZone: string) => todayIn(timeZone, new Date(iso));

/**
 * "Still going?" (3c), asked after 4 hours with no set and no "Keep going": end it at the last
 * set, or now when none is logged. Closing it any other way is "Keep going": it asks again 4
 * hours later. `quiet`: another sheet is open, so it waits.
 */
export function StillGoing({
  workout: w,
  title,
  lastSetAt,
  endAt,
  keptAt,
  timeZone,
  quiet,
  onEnd,
  onKeep,
}: {
  workout: WorkoutDto;
  title: string;
  lastSetAt: string | null;
  /** The last set it can end at; what the button offers is what is saved. */
  endAt: string | null;
  keptAt: string | null;
  timeZone: string;
  quiet: boolean;
  /** At the last set (ISO), or now. */
  onEnd: (at?: string) => void;
  onKeep: () => void;
}) {
  const ask = useClock((now) => needsStillGoing(w, lastSetAt, now, keptAt));
  const hours = useClock((now) => String(Math.floor(activeMs(w, now) / HOUR_MS)));
  const day = useClock((now) =>
    endAt === null || dayOf(endAt, timeZone) === todayIn(timeZone, new Date(now))
      ? ''
      : ` on ${weekdayName(dayOf(endAt, timeZone))}`,
  );
  const last = endAt === null ? null : `${clockTime(endAt, timeZone)}${day}`;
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
          <Button block onClick={() => onEnd(endAt ?? undefined)}>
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
