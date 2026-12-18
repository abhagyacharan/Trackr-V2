import { redirect } from 'next/navigation';
import { requireUser } from '@/server/auth/session';
import { getOnboardingState, onboardingPath } from '@/server/data/onboarding';

/** /onboarding alone: the saved step (hi for a fresh account), or Today once onboarding is finished. */
export default async function OnboardingIndex() {
  const user = await requireUser('/onboarding');
  redirect(onboardingPath(await getOnboardingState(user.id)) ?? '/today');
}
