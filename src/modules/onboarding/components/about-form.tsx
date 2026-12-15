'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { RadioChoice, RadioGroup } from '@/components/ui/radio-group';
import {
  OnboardingFoot,
  OnboardingFrame,
  OnboardingHeading,
  OnboardingNote,
  OnboardingTop,
} from './onboarding-chrome';
import { saveStep, type SaveFailure } from './save-step';

type Experience = 'new' | 'returning' | 'regular';
type Goal = 'strength' | 'muscle' | 'fit';

const EXPERIENCE: [Experience, string, string][] = [
  ['new', 'New to lifting', 'Under 6 months of training'],
  ['returning', 'Coming back', 'Trained before, had a break'],
  ['regular', 'Lifting regularly', 'Training most weeks this year'],
];
const GOAL: [Goal, string, string][] = [
  ['strength', 'Get stronger', 'Heavier numbers on the big lifts'],
  ['muscle', 'Build muscle', 'More size, more volume'],
  ['fit', 'Stay fit', 'Show up and keep moving'],
];

/** 0h About you: experience and goal. Next stays off until both are picked. */
export function AboutForm({
  experience: initialExperience,
  goal: initialGoal,
}: {
  experience: Experience | null;
  goal: Goal | null;
}) {
  const router = useRouter();
  const [experience, setExperience] = React.useState<Experience | null>(initialExperience);
  const [goal, setGoal] = React.useState<Goal | null>(initialGoal);
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<SaveFailure | null>(null);

  async function next() {
    if (!experience || !goal || busy) return;
    setBusy(true);
    setFailure(null);
    const res = await saveStep({ step: 'about', experience, goal });
    if (!res.ok) {
      setFailure(res.failure);
      setBusy(false);
      return;
    }
    router.push(`/onboarding/${res.nextStep ?? 'week'}`);
  }

  return (
    <OnboardingFrame>
      <OnboardingTop step={1} />
      <OnboardingHeading title="About you">
        Two quick questions, so the split we suggest fits.
      </OnboardingHeading>
      <div className="mt-6 grid gap-5">
        <FieldSet>
          <FieldLegend variant="label">Experience</FieldLegend>
          <RadioGroup
            aria-label="Experience"
            value={experience ?? ''}
            onValueChange={(v) => setExperience(v as Experience)}
          >
            {EXPERIENCE.map(([value, name, sub]) => (
              <RadioChoice key={value} value={value}>
                <span className="block leading-[1.2] font-extrabold">{name}</span>
                <span className="mt-[2px] block text-sm leading-[1.27] text-muted">{sub}</span>
              </RadioChoice>
            ))}
          </RadioGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">Goal</FieldLegend>
          <RadioGroup
            aria-label="Goal"
            value={goal ?? ''}
            onValueChange={(v) => setGoal(v as Goal)}
          >
            {GOAL.map(([value, name, sub]) => (
              <RadioChoice key={value} value={value}>
                <span className="block leading-[1.2] font-extrabold">{name}</span>
                <span className="mt-[2px] block text-sm leading-[1.27] text-muted">{sub}</span>
              </RadioChoice>
            ))}
          </RadioGroup>
        </FieldSet>
      </div>
      <OnboardingFoot>
        <div aria-live="polite" className="contents">
          {failure ? <OnboardingNote title={failure.title}>{failure.detail}</OnboardingNote> : null}
        </div>
        <Button pill block loading={busy} disabled={!experience || !goal} onClick={next}>
          {busy ? 'Saving' : 'Next'}
        </Button>
      </OnboardingFoot>
    </OnboardingFrame>
  );
}
