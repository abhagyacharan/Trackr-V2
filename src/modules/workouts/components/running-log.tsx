'use client';

import * as React from 'react';
import { useOpenAfterMount } from '@/lib/use-open-after-mount';
import { AddExerciseSheet } from '@/modules/exercises/components/add-exercise-sheet';
import {
  ExerciseFormSheet,
  type ExerciseFormValues,
} from '@/modules/exercises/components/exercise-form-sheet';
import { LogSheet, type LogTarget } from '@/modules/lifts/components/log-sheet';
import { useToday } from '@/modules/offline/use-today';

type Sheet =
  | { kind: 'log'; target: LogTarget }
  | { kind: 'pick' }
  | { kind: 'form'; initial: ExerciseFormValues };

/**
 * Logging from 3c with Today's own sheets, unchanged: 1b for a lift, or 1d (and 1e behind it)
 * when the day has no lifts to log. A set is an ordinary set; it belongs to the activity by its
 * time.
 */
export function useLogging(today: string): {
  /** 1b for this lift; without one, 1d to pick it. */
  log: (exerciseId: string | null) => void;
  isOpen: boolean;
  sheets: React.ReactNode;
} {
  const day = useToday(today);
  const [sheet, setSheet] = React.useState<Sheet | null>(null);
  const [target, setTarget] = React.useState<LogTarget>({});
  const [initial, setInitial] = React.useState<ExerciseFormValues | null>(null);
  // each opening mounts its sheet closed, then opens it, so the slide-up runs every time
  const [opens, setOpens] = React.useState(0);
  const logOpen = useOpenAfterMount(opens, sheet?.kind === 'log');
  const formOpen = useOpenAfterMount(opens, sheet?.kind === 'form');

  const open = (next: Sheet) => {
    if (next.kind === 'log') setTarget(next.target);
    if (next.kind === 'form') setInitial(next.initial);
    setOpens((n) => n + 1);
    setSheet(next);
  };
  const onOpenChange = (o: boolean) => {
    if (!o) setSheet(null);
  };

  const sheets = (
    <>
      <AddExerciseSheet
        open={sheet?.kind === 'pick'}
        onOpenChange={onOpenChange}
        data={day.data}
        loading={day.status === 'loading'}
        today={today}
        onPick={(e) =>
          open({
            kind: 'log',
            target: e.exerciseId ? { exerciseId: e.exerciseId } : { catalogKey: e.catalogKey! },
          })
        }
        onCreate={(name, muscle, subgroup) =>
          open({
            kind: 'form',
            initial: { name, kind: 'weights', perDumbbell: false, muscle, subgroup },
          })
        }
      />
      <LogSheet
        key={`log-${opens}`}
        open={logOpen}
        onOpenChange={onOpenChange}
        target={target}
        today={today}
      />
      {initial ? (
        <ExerciseFormSheet
          key={`form-${opens}`}
          open={formOpen}
          onOpenChange={onOpenChange}
          initial={initial}
          ownNames={day.data?.exercises.map((e) => e.name) ?? []}
          onSaved={(ex) => {
            day.retry(); // Today's data lists the new exercise after the next load
            open({
              kind: 'log',
              target: {
                exerciseId: ex.id,
                fallback: { name: ex.name, kind: ex.kind, perDumbbell: ex.perDumbbell },
              },
            });
          }}
        />
      ) : null}
    </>
  );

  return {
    log: (exerciseId) =>
      open(exerciseId ? { kind: 'log', target: { exerciseId } } : { kind: 'pick' }),
    isOpen: sheet !== null,
    sheets,
  };
}
