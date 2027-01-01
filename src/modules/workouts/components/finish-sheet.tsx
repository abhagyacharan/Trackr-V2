'use client';

import { Button } from '@/components/ui/button';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { activeMs, formatClock } from '../clock';
import type { WorkoutDto } from '../types';
import { useClock } from './running-clock';
import { Stop } from './running-icons';

const TITLE = 'Finish this activity?';

/** On its own, so only the digits render every second. */
function Time({ workout: w }: { workout: WorkoutDto }) {
  return <span className="tabular-nums">{useClock((now) => formatClock(activeMs(w, now)))}</span>;
}

/**
 * "Finish this activity?" (3c): asked every time, so a stray touch never ends one. The clock runs
 * on behind the question and it ends when Finish activity is tapped: a question left open in a
 * pocket costs no time. A sheet on the phone, a dialog on desktop.
 */
export function FinishSheet({
  open,
  onOpenChange,
  workout: w,
  title,
  sets,
  onFinish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workout: WorkoutDto;
  title: string;
  /** Sets logged inside it; said for weight training only. */
  sets: number;
  onFinish: () => void;
}) {
  const logged =
    w.kind !== 'weights'
      ? ''
      : sets === 0
        ? ' · no sets logged yet'
        : ` · ${sets} ${sets === 1 ? 'set' : 'sets'}`;
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={TITLE}>
      <div>
        <SheetHeader title={TITLE}>
          <p>
            {title} · <Time workout={w} />
            {logged}
          </p>
        </SheetHeader>
        <div className="mt-5 grid gap-2">
          <Button block onClick={onFinish}>
            <Stop size={16} />
            Finish activity
          </Button>
          <Button variant="secondary" block onClick={() => onOpenChange(false)}>
            Keep going
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
