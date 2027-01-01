import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SUMMARY_SHELL } from '@/modules/offline/constants';
import { todayIn } from '@/modules/today/dates';
import { WorkoutScreen } from '@/modules/workouts/components/running-screen';
import { requireUser } from '@/server/auth/session';
import { getProfile } from '@/server/data/profile';
import { getWorkoutSummary } from '@/server/data/workouts';

export const metadata: Metadata = { title: 'Activity summary · Trackr' };

/**
 * 3d Summary. The id is checked here against the signed-in user's workouts: a malformed, missing
 * or not-owned id answers the same 404 as screen 9a (no loading.tsx on this path, so the 404 goes
 * out before anything streams). The summary itself is read on the phone (useWorkoutSummary).
 *
 * /activity/summary is this page for no workout: the one copy the service worker keeps and
 * answers every /activity/<id> with when there is no network (sw.ts). It holds no workout's data.
 */
export default async function WorkoutPage({ params }: { params: Promise<{ workoutId: string }> }) {
  const { workoutId } = await params;
  const path = `/activity/${encodeURIComponent(workoutId)}`;
  const user = await requireUser(path);
  const [found, { timeZone }] = await Promise.all([
    path === SUMMARY_SHELL || getWorkoutSummary(user.id, workoutId),
    getProfile(user.id),
  ]);
  if (!found) notFound();
  return <WorkoutScreen initialDate={todayIn(timeZone)} timeZone={timeZone} />;
}
