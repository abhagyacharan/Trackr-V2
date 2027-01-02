'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item } from '@/components/ui/item';
import { ResponsiveSheet } from '@/components/ui/responsive-sheet';
import { catalogExercise } from '@/modules/exercises/catalog';
import { TEMPLATES, type TemplateKey } from '@/modules/onboarding/templates';
import {
  OnboardingFoot,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingNote,
  OnboardingTop,
} from './onboarding-chrome';
import { saveStep, type SaveFailure } from './save-step';

type Pickable = Exclude<TemplateKey, 'empty'>;

const NAMES: Record<Pickable, string> = {
  upper_lower: 'Upper / Lower',
  ppl: 'Push / Pull / Legs',
  full_body: 'Full body',
  bro: 'Bro split',
};

const ORDER: Pickable[] = ['upper_lower', 'ppl', 'full_body', 'bro'];

/** The exercises of a template once each, in order: the first five by name, then "+N". */
export function previewOf(key: Pickable): string {
  const names: string[] = [];
  for (const day of TEMPLATES[key])
    for (const k of day.exercises) {
      const n = catalogExercise(k)?.name;
      if (n && !names.includes(n)) names.push(n);
    }
  const shown = names.slice(0, 5).join(', ');
  return names.length > 5 ? `${shown} +${names.length - 5}` : shown;
}

/**
 * 0j Pick a split: the suggested template first, then the rest; tapping one saves it and goes on.
 * Start empty goes to 0k with no days. When the split was edited since a template made it, a pick
 * asks "Replace your edits?" first.
 */
export function SplitPick({
  suggested,
  daysPerWeek,
  hasEdits,
}: {
  suggested: Pickable;
  daysPerWeek: number;
  hasEdits: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<TemplateKey | null>(null);
  const [failure, setFailure] = React.useState<SaveFailure | null>(null);
  const [asking, setAsking] = React.useState<TemplateKey | null>(null);
  const order = [suggested, ...ORDER.filter((k) => k !== suggested)];

  async function choose(template: TemplateKey, replace = false) {
    if (busy) return;
    setBusy(template);
    setFailure(null);
    const res = await saveStep({ step: 'split', template, replace });
    if (!res.ok) {
      // An edit that was saved after this page was made: ask now.
      if (res.hasEdits) setAsking(template);
      else setFailure(res.failure);
      setBusy(null);
      return;
    }
    router.push(`/onboarding/${res.nextStep ?? 'edit'}`);
  }

  function pick(template: TemplateKey) {
    if (hasEdits) setAsking(template);
    else void choose(template);
  }

  return (
    <OnboardingFrame>
      <OnboardingTop step={3} backHref="/onboarding/week" />
      <OnboardingHeading title="Pick a split">
        A starting point. You&apos;ll rename, add and remove anything on the next step.
      </OnboardingHeading>

      <div className="mt-6 grid gap-2" aria-busy={busy ? true : undefined}>
        {order.map((key) => {
          const days = TEMPLATES[key].map((d) => d.name);
          return (
            <Item key={key} variant="choice" size="choice" asChild>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => pick(key)}
                className="items-start p-4 disabled:cursor-progress disabled:opacity-70"
              >
                <span className="min-w-0 flex-1">
                  {key === suggested ? (
                    <Badge variant="tag" className="mb-1 flex">
                      Suggested for {daysPerWeek} {daysPerWeek === 1 ? 'day' : 'days'} a week
                    </Badge>
                  ) : null}
                  <span className="block text-lg font-extrabold">{NAMES[key]}</span>
                  <span className="mt-1 block text-sm font-semibold">
                    {days.length} days · {days.join(', ')}
                  </span>
                  <span className="block text-sm font-medium text-muted">{previewOf(key)}</span>
                </span>
                <span aria-hidden="true" className="mt-[2px] text-muted">
                  <ChevronRight />
                </span>
              </button>
            </Item>
          );
        })}
      </div>

      <OnboardingFoot className="pt-4">
        <div aria-live="polite" className="contents">
          {failure ? <OnboardingNote title={failure.title}>{failure.detail}</OnboardingNote> : null}
        </div>
        <Button
          variant="ghost"
          pill
          block
          loading={busy === 'empty'}
          disabled={busy !== null}
          onClick={() => pick('empty')}
        >
          {busy === 'empty' ? 'Saving' : 'Start empty'}
        </Button>
      </OnboardingFoot>

      <ResponsiveSheet
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Replace your edits?"
        description="Picking a split again replaces the days and exercises you changed on the next step."
        showTitle
      >
        <div className="mt-2 flex flex-col gap-2 lg:flex-row-reverse lg:justify-start">
          <Button
            pill
            className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
            onClick={() => {
              const t = asking;
              setAsking(null);
              if (t) void choose(t, true);
            }}
          >
            Replace
          </Button>
          <Button
            variant="ghost"
            pill
            className="lg:min-h-12 lg:rounded-md lg:text-base lg:font-bold"
            onClick={() => setAsking(null)}
          >
            Keep my edits
          </Button>
        </div>
      </ResponsiveSheet>
    </OnboardingFrame>
  );
}
