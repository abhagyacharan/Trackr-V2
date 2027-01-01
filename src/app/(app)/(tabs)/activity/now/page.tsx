import type { Metadata } from 'next';
import { todayIn } from '@/modules/today/dates';
import { WorkoutScreen } from '@/modules/workouts/components/running-screen';
import { requireUser } from '@/server/auth/session';
import { getProfile } from '@/server/data/profile';

export const metadata: Metadata = { title: 'Training · Trackr' };

/**
 * 3c While training. What runs is known on the phone (useWorkout), so the page holds nothing of
 * it: the saved copy opens offline and never shows an old activity.
 */
export default async function NowPage() {
  const user = await requireUser('/activity/now');
  const { timeZone } = await getProfile(user.id);
  return <WorkoutScreen initialDate={todayIn(timeZone)} timeZone={timeZone} />;
}
