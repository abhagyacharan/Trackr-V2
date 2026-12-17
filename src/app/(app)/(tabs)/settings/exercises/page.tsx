import type { Metadata } from 'next';
import { FadeIn } from '@/components/ui/fade-in';
import { ExerciseListPage } from '@/modules/exercises/components/exercise-list-page';
import { todayIn } from '@/modules/today/dates';
import { requireUser } from '@/server/auth/session';
import { getExerciseList } from '@/server/data/exercises';
import { getProfile } from '@/server/data/profile';

export const metadata: Metadata = { title: 'Exercises · Trackr' };

/** 4e Exercises: the user's exercises A–Z with days logged and last logged; search, archived. */
export default async function ExercisesPage() {
  const user = await requireUser('/settings/exercises');
  const [exercises, profile] = await Promise.all([getExerciseList(user.id), getProfile(user.id)]);
  return (
    <FadeIn>
      <ExerciseListPage exercises={exercises} today={todayIn(profile.timeZone)} />
    </FadeIn>
  );
}
