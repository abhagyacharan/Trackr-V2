import { redirect } from 'next/navigation';
import { requireUser } from '@/server/auth/session';
import { getOnboardingState } from '@/server/data/onboarding';

/** /onboarding alone: the saved step, or Today once onboarding is finished. */
export default async function OnboardingIndex() {
  const user = await requireUser('/onboarding');
  const { step } = await getOnboardingState(user.id);
  redirect(step ? `/onboarding/${step}` : '/today');
}
