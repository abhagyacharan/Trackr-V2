import { MUSCLES } from '@/modules/exercises/catalog';
import { MUSCLE_LABEL } from '@/modules/exercises/components/exercise-list';
import { SectionHead } from '@/modules/progress/components/parts';
import type { MuscleSets, WorkoutRow } from '../types';

const KEYS: (keyof MuscleSets)[] = [...MUSCLES, 'none'];

/**
 * 3d "Sets per muscle": how the session was spread, most sets first, with last time's count when
 * there is one. Not shown when no lift of it has a muscle.
 */
export function SummaryMuscles({
  workout: { muscles = {} },
  previous,
}: {
  workout: WorkoutRow;
  previous: WorkoutRow | null;
}) {
  const rows = KEYS.flatMap((key) => {
    const sets = muscles[key];
    return sets ? [{ key, sets, last: previous?.muscles?.[key] ?? 0 }] : [];
  }).sort((a, b) => b.sets - a.sets);
  if (rows.every((r) => r.key === 'none')) return null;
  return (
    <section aria-labelledby="muscles-h">
      <SectionHead id="muscles-h" title="Sets per muscle" />
      <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-md bg-surface p-4">
        {rows.map((r) => (
          <li key={r.key} className="contents">
            <span className="font-bold">{r.key === 'none' ? 'Other' : MUSCLE_LABEL[r.key]}</span>
            <span aria-hidden="true" className="h-[10px] overflow-hidden rounded-sm bg-well">
              <span
                className="block h-full rounded-sm bg-ink"
                style={{ width: `${(r.sets / rows[0].sets) * 100}%` }}
              />
            </span>
            <span className="text-right text-sm whitespace-nowrap text-muted">
              <b className="mr-1 font-display text-num-row leading-none font-extrabold text-ink">
                {r.sets}
              </b>
              <span className="sr-only">{r.sets === 1 ? 'set' : 'sets'}</span>
              {r.last ? ` last ${r.last}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
