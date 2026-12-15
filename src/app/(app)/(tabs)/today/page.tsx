import type { Metadata } from 'next';
import { getProfile } from '@/server/data/profile';
import { requireUser } from '@/server/auth/session';
import { todayIn } from '@/modules/today/dates';
import { TodayView } from '@/modules/today/today-view';

export const metadata: Metadata = { title: 'Today · Trackr' };

export default async function TodayPage() {
  const user = await requireUser('/today');
  const profile = await getProfile(user.id);
  // The view works out the date again on the phone (the page may come from the offline cache).
  return (
    <TodayView
      initialDate={todayIn(profile.timeZone)}
      timeZone={profile.timeZone}
      email={user.email}
      verified={user.emailVerified}
    />
  );
}
