import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { FADE_COLUMN } from '@/components/ui/fade-column';
import { FadeIn } from '@/components/ui/fade-in';
import { isTimeZone } from '@/lib/time-zone';
import { AboutForm } from '@/modules/onboarding/components/about-form';
import { EditSplit } from '@/modules/onboarding/components/edit-split';
import { SplitPick } from '@/modules/onboarding/components/split-pick';
import { splitHasEdits } from '@/modules/onboarding/components/template-match';
import { WeekForm } from '@/modules/onboarding/components/week-form';
import { requireUser } from '@/server/auth/session';
import { TZ_COOKIE } from '@/server/auth/tz-cookie';
import {
  getOnboardingState,
  onboardingPath,
  STEPS,
  type OnboardingStep,
} from '@/server/data/onboarding';
import { getSplitEditor } from '@/server/data/split';

const isStep = (s: string): s is OnboardingStep => (STEPS as readonly string[]).includes(s);

/**
 * /onboarding/about | week | split | edit (0h to 0k). A step later than the saved one goes back to
 * the saved step; earlier ones are open (Back keeps the answers); a finished user goes to Today.
 */
export default async function OnboardingStepPage({
  params,
}: {
  params: Promise<{ step: string }>;
}) {
  const { step } = await params;
  if (!isStep(step)) notFound();
  const user = await requireUser(`/onboarding/${step}`);
  const state = await getOnboardingState(user.id);
  if (!state.step) redirect('/today');
  if (STEPS.indexOf(step) > STEPS.indexOf(state.step)) redirect(onboardingPath(state) ?? '/today');

  const { profile } = state;
  const wrap = (content: React.ReactNode) => (
    <FadeIn className={`${FADE_COLUMN} lg:flex-none`}>{content}</FadeIn>
  );
  switch (step) {
    case 'about':
      return wrap(<AboutForm experience={profile.experience} goal={profile.goal} />);
    case 'week': {
      // Not saved yet: the zone the browser told us at sign-up (the profile may still say UTC).
      let timeZone = profile.timeZone;
      if (profile.daysPerWeek == null) {
        const raw = (await cookies()).get(TZ_COOKIE)?.value;
        const fromCookie = raw ? decodeURIComponent(raw) : null;
        if (fromCookie && isTimeZone(fromCookie)) timeZone = fromCookie;
      }
      return wrap(
        <WeekForm daysPerWeek={profile.daysPerWeek} units={profile.units} timeZone={timeZone} />,
      );
    }
    case 'split': {
      const split = await getSplitEditor(user.id);
      return wrap(
        <SplitPick
          suggested={state.suggestedTemplate}
          daysPerWeek={profile.daysPerWeek ?? 3}
          hasEdits={splitHasEdits(split)}
        />,
      );
    }
    case 'edit':
      return wrap(<EditSplit initial={await getSplitEditor(user.id)} />);
  }
}
