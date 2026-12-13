import type { Metadata } from 'next';
import { getProfile } from '@/server/data/profile';
import { requireUser } from '@/server/auth/session';
import { formatTodayDate } from '@/modules/today/format-date';
import { TodayView } from '@/modules/today/today-view';

export const metadata: Metadata = { title: 'Today · Trackr' };

export default async function TodayPage() {
  const user = await requireUser('/today');
  const profile = await getProfile(user.id);
  return (
    <TodayView
      date={formatTodayDate(new Date(), profile.timeZone)}
      email={user.email}
      verified={user.emailVerified}
    />
  );
}
