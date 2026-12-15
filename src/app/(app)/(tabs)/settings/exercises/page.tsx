import type { Metadata } from 'next';
import { ExerciseListPage } from '@/modules/exercises/components/exercise-list-page';
import { requireUser } from '@/server/auth/session';
import { getExerciseList } from '@/server/data/exercises';

export const metadata: Metadata = { title: 'Exercises · Trackr' };

/** 4e Exercises: the user's exercises A–Z with days logged and last logged; search, archived. */
export default async function ExercisesPage() {
  const user = await requireUser('/settings/exercises');
  return <ExerciseListPage exercises={await getExerciseList(user.id)} />;
}
