import type { Metadata } from 'next';
import { FadeIn } from '@/components/ui/fade-in';
import { HabitsSettings } from '@/modules/habits/components/habits-settings';
import { requireUser } from '@/server/auth/session';
import { getHabits } from '@/server/data/habits';

export const metadata: Metadata = { title: 'Habits · Trackr' };

/** 4d Habits: the user's habits in order, with the last seven days; add, rename, reorder, archive. */
export default async function HabitsPage() {
  const user = await requireUser('/settings/habits');
  return (
    <FadeIn>
      <HabitsSettings initial={await getHabits(user.id)} />
    </FadeIn>
  );
}
