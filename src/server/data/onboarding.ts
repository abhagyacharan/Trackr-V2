import { eq } from 'drizzle-orm';
import { suggestTemplate, type TemplateKey } from '@/modules/onboarding/templates';
import { db } from '../db';
import { profile } from '../db/schema';
import { ensureProfile } from './profile';

export { onboardingPath } from '@/modules/onboarding/path';

export type OnboardingStep = 'about' | 'week' | 'split' | 'edit';

export const STEPS: readonly OnboardingStep[] = ['about', 'week', 'split', 'edit'];

/** profile.onboarding_step (1..4, null when done) as a step name. */
export const stepName = (n: number | null): OnboardingStep | null =>
  n == null ? null : (STEPS[n - 1] ?? null);

export type OnboardingState = {
  /** The step to show; null: onboarding is finished. */
  step: OnboardingStep | null;
  profile: {
    experience: 'new' | 'returning' | 'regular' | null;
    goal: 'strength' | 'muscle' | 'fit' | null;
    daysPerWeek: number | null;
    units: 'kg' | 'lb';
    timeZone: string;
  };
  /** From days per week (3 when not chosen yet). */
  suggestedTemplate: Exclude<TemplateKey, 'empty'>;
};

/** Where the signed-in user is in onboarding and what they have saved so far. */
export async function getOnboardingState(userId: string): Promise<OnboardingState> {
  const read = () =>
    db
      .select({
        experience: profile.experience,
        goal: profile.goal,
        daysPerWeek: profile.daysPerWeek,
        units: profile.units,
        timeZone: profile.timeZone,
        onboardingStep: profile.onboardingStep,
      })
      .from(profile)
      .where(eq(profile.userId, userId))
      .limit(1);
  let [row] = await read();
  if (!row) {
    await ensureProfile(userId);
    [row] = await read();
  }
  if (!row) throw new Error('Profile not found');
  const { onboardingStep, ...fields } = row;
  return {
    step: stepName(onboardingStep),
    profile: fields,
    suggestedTemplate: suggestTemplate(fields.daysPerWeek ?? 3),
  };
}
