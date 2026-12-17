import type { Metadata } from 'next';
import { FadeIn } from '@/components/ui/fade-in';
import { SplitSettings } from '@/modules/split/components/split-settings';
import { todayIn } from '@/modules/today/dates';
import { nextUp } from '@/modules/today/next-up';
import { requireUser } from '@/server/auth/session';
import { db } from '@/server/db';
import { lastTrainingBefore } from '@/server/data/lifts';
import { getProfile } from '@/server/data/profile';
import { getSplitEditor } from '@/server/data/split';

export const metadata: Metadata = { title: 'Split · Trackr' };

/** 4b Split: the rotation in order; the day after the last one trained is marked "Next up". */
export default async function SplitPage() {
  const user = await requireUser('/settings/split');
  const [split, profile] = await Promise.all([getSplitEditor(user.id), getProfile(user.id)]);
  const date = todayIn(profile.timeZone);
  const next = nextUp({
    date,
    days: split.days,
    chosenDayId: null,
    trainedToday: false,
    last: await lastTrainingBefore(db, user.id, date),
  });
  return (
    <FadeIn>
      <SplitSettings initial={split} nextUpId={next && !next.isRest ? next.dayId : null} />
    </FadeIn>
  );
}
