'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldDescription, FieldLegend, FieldSet } from '@/components/ui/field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  OnboardingFoot,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingNote,
  OnboardingTop,
} from './onboarding-chrome';
import { saveStep, type SaveFailure } from './save-step';
import { TimeZoneSheet } from './time-zone-sheet';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

function clockIn(zone: string, now: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return '';
  }
}

/** 0i Your week: days a week (the streak target), kg or lb, and the time zone. */
export function WeekForm({
  daysPerWeek: initialDays,
  units: initialUnits,
  timeZone: initialZone,
}: {
  daysPerWeek: number | null;
  units: 'kg' | 'lb';
  timeZone: string;
}) {
  const router = useRouter();
  const [days, setDays] = React.useState(String(initialDays ?? 4));
  const [units, setUnits] = React.useState<'kg' | 'lb'>(initialUnits);
  const [zone, setZone] = React.useState(initialZone);
  const [picked, setPicked] = React.useState(false);
  const [pickZone, setPickZone] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<SaveFailure | null>(null);
  // Known only in the browser, so shown after the first paint (no hydration mismatch).
  const [now, setNow] = React.useState<Date | null>(null);
  React.useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const every = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, []);
  const clock = now ? clockIn(zone, now) : '';

  async function next() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    const res = await saveStep({ step: 'week', daysPerWeek: Number(days), units, timeZone: zone });
    if (!res.ok) {
      setFailure(res.failure);
      setBusy(false);
      return;
    }
    router.push(`/onboarding/${res.nextStep ?? 'split'}`);
  }

  const source = picked ? 'Chosen by you' : 'Detected from this device';

  return (
    <OnboardingFrame>
      <OnboardingTop step={2} backHref="/onboarding/about" />
      <OnboardingHeading title="Your week">
        How often you plan to train. Miss a day and the week still counts if you hit this number.
      </OnboardingHeading>
      <div className="mt-6 grid gap-5">
        <FieldSet>
          <FieldLegend variant="label">Gym days per week</FieldLegend>
          <ToggleGroup
            type="single"
            variant="number"
            aria-label="Gym days per week"
            value={days}
            onValueChange={(v) => v && setDays(v)}
          >
            {DAYS.map((n) => (
              <ToggleGroupItem key={n} value={String(n)}>
                {n}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldDescription>Your streak grows each week you reach {days}.</FieldDescription>
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Units</FieldLegend>
          <ToggleGroup
            type="single"
            block
            aria-label="Units"
            value={units}
            onValueChange={(v) => v && setUnits(v as 'kg' | 'lb')}
          >
            <ToggleGroupItem value="kg" className="min-h-12">
              kg
            </ToggleGroupItem>
            <ToggleGroupItem value="lb" className="min-h-12">
              lb
            </ToggleGroupItem>
          </ToggleGroup>
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Time zone</FieldLegend>
          <div data-card="" className="flex items-center gap-3 rounded-md bg-surface px-4 py-3">
            <span className="grid size-[36px] shrink-0 place-items-center rounded-sm bg-well text-muted">
              <Globe aria-hidden="true" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold [overflow-wrap:anywhere]">
                {zone.replace(/_/g, ' ')}
              </span>
              <span className="block text-sm text-muted">
                {source}
                {clock ? ` · ${clock} now` : ''}
              </span>
            </span>
            <Button variant="link" size="sm" onClick={() => setPickZone(true)}>
              Change<span className="sr-only"> time zone</span>
            </Button>
          </div>
        </FieldSet>
      </div>

      <OnboardingFoot>
        <div aria-live="polite" className="contents">
          {failure ? <OnboardingNote title={failure.title}>{failure.detail}</OnboardingNote> : null}
        </div>
        <Button pill block loading={busy} onClick={next}>
          {busy ? 'Saving' : 'Next'}
        </Button>
      </OnboardingFoot>

      <TimeZoneSheet
        open={pickZone}
        onOpenChange={setPickZone}
        value={zone}
        onPick={(z) => {
          setZone(z);
          setPicked(true);
        }}
      />
    </OnboardingFrame>
  );
}
