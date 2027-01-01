import type { Metadata } from 'next';
import { HistoryView } from '@/modules/workouts/components/history-view';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Activities · Trackr' };

/** 3e Activities. The view reads through the offline client (useWorkouts). */
export default async function HistoryPage() {
  await requireUser('/activity/history');
  return <HistoryView />;
}
