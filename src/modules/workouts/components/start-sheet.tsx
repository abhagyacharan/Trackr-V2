'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { RadioChoice, RadioGroup } from '@/components/ui/radio-group';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/cn';
import { Play } from '@/modules/activity/components/icons';
import { useToday } from '@/modules/offline/use-today';
import { useWorkout } from '@/modules/offline/use-workouts';
import { SheetHeader } from '@/modules/today/components/sheet-header';
import { dayPosition, shownDay } from '@/modules/today/summary';
import { WORKOUT_TITLES } from '../titles';
import { WORKOUT_KINDS, type WorkoutKind } from '../types';
import { useProfile } from './workout-row';

// 3b Start activity: a bottom sheet on the phone, a dialog on desktop. Weight training is chosen
// already, and says which split day it will use. Text only, no icons. Works offline: the start is
// saved on the phone first.

const label = (kind: WorkoutKind) => (kind === 'other' ? 'Other' : WORKOUT_TITLES[kind]);

/** "Push · Day 1 of 6"; "Any lifts you log" on a rest day or with no split. */
function useSplitLine(): string {
  const { today } = useProfile();
  const { data } = useToday(today);
  const shown = data ? shownDay(data) : null;
  if (!shown || shown.day.isRest) return 'Any lifts you log';
  return `${shown.day.name} · ${dayPosition(shown.index, shown.total)}`;
}

function StartForm({ onClose }: { onClose: () => void }) {
  const { start } = useWorkout();
  const router = useRouter();
  const splitLine = useSplitLine();
  const [kind, setKind] = React.useState<WorkoutKind>('weights');
  const [busy, setBusy] = React.useState(false);
  // Set at once: a second tap can come before the render that disables the button.
  const starting = React.useRef(false);

  async function go() {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      await start(kind);
    } catch {
      starting.current = false;
      setBusy(false);
      toast.error("Couldn't start the activity. Try again.");
      return;
    }
    onClose();
    router.push('/activity/now');
  }

  return (
    <>
      <SheetHeader title="Start activity" action="Close" onAction={onClose} />
      <RadioGroup
        aria-label="Activity"
        value={kind}
        onValueChange={(v) => setKind(v as WorkoutKind)}
        className="mt-4 grid-cols-2"
      >
        {WORKOUT_KINDS.map((k) => (
          <RadioChoice
            key={k}
            value={k}
            // The ring sits at the end of the card (the prototype's .choice).
            className={cn(
              'min-h-row flex-row-reverse bg-well px-3 py-2',
              k === 'weights' && 'col-span-2 min-h-[72px]',
            )}
          >
            <span className="block font-extrabold">{label(k)}</span>
            {k === 'weights' ? (
              <span className="mt-[2px] block text-sm [overflow-wrap:anywhere] text-muted">
                {splitLine}
              </span>
            ) : null}
          </RadioChoice>
        ))}
      </RadioGroup>
      <Button size="pill" block className="mt-5" loading={busy} onClick={() => void go()}>
        <Play />
        Start
      </Button>
    </>
  );
}

export function StartSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Start activity">
      {/* Mounted with each opening, so weight training is chosen again. */}
      <StartForm onClose={() => onOpenChange(false)} />
    </ResponsiveSheet>
  );
}
