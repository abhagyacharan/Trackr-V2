// 4e Exercises: what its rows say and how the search matches. Pure.
import type { ExerciseListItem } from '@/modules/progress/types';
import { formatDay } from '@/modules/today/format-date';
import { nameKey } from '../catalog';
import { MUSCLE_LABEL } from './exercise-list';

/** The sub line: "Chest · 11 days · last Mon 7 Dec", "No muscle group · Never logged". */
export function exerciseSubline(e: ExerciseListItem, today: string): string {
  const muscle = e.muscle ? MUSCLE_LABEL[e.muscle] : 'No muscle group';
  if (!e.lastLogged) return `${muscle} · Never logged`;
  const last = `last ${formatDay(e.lastLogged, 'short', today)}`;
  // Archived ones keep it short (4e "Archived open")
  if (e.archived) return `${muscle} · ${last}`;
  return `${muscle} · ${e.daysLogged} ${e.daysLogged === 1 ? 'day' : 'days'} · ${last}`;
}

/** Case-insensitive match of the search on the exercise's name. */
export function matchesSearch(name: string, query: string): boolean {
  const q = nameKey(query);
  return !q || nameKey(name).includes(q);
}
