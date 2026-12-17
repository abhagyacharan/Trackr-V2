import type { Metadata } from 'next';
import { ActivityView } from '@/modules/activity/components/activity-view';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Activity · Trackr' };

/**
 * 3a Activity. The view reads through the offline client (useActivity) and reads Google's
 * ?connected= / ?error= on the phone, so the page itself only checks the session.
 */
export default async function ActivityPage() {
  await requireUser('/activity');
  return <ActivityView />;
}
