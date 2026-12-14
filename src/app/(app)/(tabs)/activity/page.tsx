import type { Metadata } from 'next';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Activity · Trackr' };

export default async function ActivityPage() {
  await requireUser('/activity');
  return <TabRootPage title="Activity" active="activity" />;
}
