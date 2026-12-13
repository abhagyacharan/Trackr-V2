import type { Metadata } from 'next';
import { TabRootPage } from '@/components/shell/tab-root-page';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Progress · Trackr' };

export default async function ProgressPage() {
  await requireUser('/progress');
  return <TabRootPage title="Progress" active="progress" />;
}
