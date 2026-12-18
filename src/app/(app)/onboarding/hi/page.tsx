import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { Hi } from '@/modules/onboarding/components/hi';
import { greetingName } from '@/modules/onboarding/path';
import { requireUser } from '@/server/auth/session';
import { getOnboardingState, onboardingPath } from '@/server/data/onboarding';

export const metadata: Metadata = { title: 'Welcome · Trackr' };

/**
 * /onboarding/hi (0w): shown once, to an account that has not saved anything of 0h yet. A user
 * who left later in onboarding goes to their step; a finished one to Today.
 */
export default async function HiPage() {
  const user = await requireUser('/onboarding/hi');
  const path = onboardingPath(await getOnboardingState(user.id));
  if (path !== '/onboarding/hi') redirect(path ?? '/today');
  return (
    <FadeIn className={`${FADE_COLUMN} lg:flex-none`}>
      <Hi name={greetingName(user.name, user.email)} />
    </FadeIn>
  );
}
