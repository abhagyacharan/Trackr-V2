import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { LiftView } from '@/modules/progress/components/lift-view';
import { todayIn } from '@/modules/today/dates';
import { requireUser } from '@/server/auth/session';
import { getExerciseList } from '@/server/data/exercises';
import { getProfile } from '@/server/data/profile';

export const metadata: Metadata = { title: 'Lift · Trackr' };

/**
 * 2b Lift. The id is checked here, on the server, against the signed-in user's exercises: a
 * malformed, missing or not-owned id answers the same 404 as screen 9a. There is no loading.tsx
 * on this path, so the 404 is sent before anything streams. The view then reads the lift
 * through the offline client (useLift).
 */
export default async function LiftPage({ params }: { params: Promise<{ exerciseId: string }> }) {
  const { exerciseId } = await params;
  const user = await requireUser(`/progress/${encodeURIComponent(exerciseId)}`);
  if (!z.uuid().safeParse(exerciseId).success) notFound();
  const [exercises, profile] = await Promise.all([getExerciseList(user.id), getProfile(user.id)]);
  const ex = exercises.find((e) => e.id === exerciseId);
  if (!ex) notFound();
  return (
    <LiftView
      header={{
        id: ex.id,
        name: ex.name,
        kind: ex.kind,
        perDumbbell: ex.perDumbbell,
        muscle: ex.muscle,
      }}
      initialDate={todayIn(profile.timeZone)}
      timeZone={profile.timeZone}
    />
  );
}
