import type { Metadata } from 'next';
import { ProgressView } from '@/modules/progress/components/progress-view';
import { requireUser } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Progress · Trackr' };

/**
 * 2a Progress. The view reads through the offline client (useProgress), so the page itself
 * only checks the session. In a route group so its loading.tsx does not wrap 2b: a missing or
 * not-owned lift there must answer a real 404, before any streaming starts.
 */
export default async function ProgressPage() {
  await requireUser('/progress');
  return <ProgressView />;
}
