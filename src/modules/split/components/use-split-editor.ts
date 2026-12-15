'use client';

import * as React from 'react';
import { toast } from '@/components/ui/sonner';
import { GUARD_ERRORS } from '@/lib/action-errors';
import {
  addDayExercise,
  createSplitDay,
  deleteSplitDay,
  removeDayExercise,
  renameSplitDay,
  reorderDayExercises,
  reorderSplitDays,
} from '@/modules/split/actions';
import type { SplitEditorDto } from '@/modules/split/types';
import {
  removeDayIn,
  removeExerciseIn,
  renameDayIn,
  reorderDaysIn,
  reorderExercisesIn,
} from './editor-state';

type Result = { ok: true; data: SplitEditorDto } | { ok: false; error: string };

type Op = {
  /** The change shown at once. Null: nothing to show first (the server's answer is the change). */
  optimistic: ((dto: SplitEditorDto) => SplitEditorDto) | null;
  run: () => Promise<Result>;
  /** Called with the server's state once the op is saved, or null when it was refused. */
  done?: (data: SplitEditorDto | null) => void;
  /** What went wrong, in words, for a retry banner. */
  failTitle: string;
};

export type SplitEditorError = { title: string; detail: string };

export type SaveStatus = 'idle' | 'saving' | 'saved';

export type AddExerciseInput = { catalogKey: string } | { exerciseId: string };

const OFFLINE = "You're offline. Your change is still here; try again when you have signal.";

/** Server errors that mean "the thing you changed is gone", in the editor's words. */
function refusal(error: string): string {
  if (error === 'not_found')
    return 'That was changed somewhere else. The list is up to date again.';
  if (error === 'invalid') return "That change isn't allowed. The list is back as it was.";
  if (error === 'name_taken') return 'You already have an exercise with that name.';
  return error;
}

/**
 * State of the split editor (0k, 4b, 4c). Changes are applied at once and sent one after another
 * (each server action returns the whole editor state). A refused change reverts to the last saved
 * state with a toast; a network failure keeps the edit on screen and offers Try again.
 */
export function useSplitEditor(initial: SplitEditorDto) {
  const [data, setData] = React.useState(initial);
  const [status, setStatus] = React.useState<SaveStatus>('idle');
  const [error, setError] = React.useState<SplitEditorError | null>(null);
  const confirmed = React.useRef(initial);
  const queue = React.useRef<Op[]>([]);
  const running = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const pump = React.useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setStatus('saving');
    setError(null);
    if (timer.current) clearTimeout(timer.current);
    while (queue.current.length > 0) {
      const op = queue.current[0]!;
      let res: Result;
      try {
        res = await op.run();
      } catch {
        // No network: keep the edits on screen and wait for Try again.
        running.current = false;
        setStatus('idle');
        setError({ title: op.failTitle, detail: OFFLINE });
        return;
      }
      if (!res.ok && res.error === GUARD_ERRORS.rateLimited) {
        // Too many changes at once: nothing was refused, so keep the edits and wait for Try again.
        running.current = false;
        setStatus('idle');
        setError({ title: op.failTitle, detail: res.error });
        return;
      }
      queue.current.shift();
      if (res.ok) {
        confirmed.current = res.data;
        op.done?.(res.data);
        if (queue.current.length === 0) setData(res.data);
      } else {
        // Refused: later changes were made on top of this one, so drop them and go back.
        for (const dropped of queue.current) dropped.done?.(null);
        op.done?.(null);
        queue.current = [];
        setData(confirmed.current);
        toast.error(op.failTitle, { description: refusal(res.error) });
      }
    }
    running.current = false;
    setStatus('saved');
    timer.current = setTimeout(() => setStatus('idle'), 1600);
  }, []);

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const enqueue = React.useCallback(
    (op: Op) => {
      if (op.optimistic) setData(op.optimistic);
      queue.current.push(op);
      void pump();
    },
    [pump],
  );

  const retry = React.useCallback(() => void pump(), [pump]);

  const addDay = React.useCallback(
    (name: string, isRest: boolean) =>
      new Promise<string | null>((resolve) => {
        const before = new Set(confirmed.current.days.map((d) => d.id));
        enqueue({
          optimistic: null,
          failTitle: isRest ? "Couldn't add the rest day" : "Couldn't add the day",
          run: () => createSplitDay({ name, isRest }),
          done: (next) => resolve(next?.days.find((d) => !before.has(d.id))?.id ?? null),
        });
      }),
    [enqueue],
  );

  return {
    data,
    status,
    error,
    retry,
    /** The server's answer is awaited; resolves with the new day's id (null when refused). */
    addDay,
    renameDay: (id: string, name: string) =>
      enqueue({
        optimistic: (d) => renameDayIn(d, id, name),
        failTitle: "Couldn't rename the day",
        run: () => renameSplitDay({ id, name }),
      }),
    removeDay: (id: string) =>
      enqueue({
        optimistic: (d) => removeDayIn(d, id),
        failTitle: "Couldn't delete the day",
        run: () => deleteSplitDay({ id }),
      }),
    reorderDays: (ids: string[]) =>
      enqueue({
        optimistic: (d) => reorderDaysIn(d, ids),
        failTitle: "Couldn't save the new order",
        run: () => reorderSplitDays({ ids }),
      }),
    addExercise: (dayId: string, input: AddExerciseInput) =>
      enqueue({
        optimistic: null,
        failTitle: "Couldn't add the exercise",
        run: () => addDayExercise({ dayId, ...input }),
      }),
    removeExercise: (dayId: string, exerciseId: string) =>
      enqueue({
        optimistic: (d) => removeExerciseIn(d, dayId, exerciseId),
        failTitle: "Couldn't remove the exercise",
        run: () => removeDayExercise({ dayId, exerciseId }),
      }),
    reorderExercises: (dayId: string, ids: string[]) =>
      enqueue({
        optimistic: (d) => reorderExercisesIn(d, dayId, ids),
        failTitle: "Couldn't save the new order",
        run: () => reorderDayExercises({ dayId, exerciseIds: ids }),
      }),
    /** Replace the whole state (after something outside the editor changed it, e.g. Create). */
    adopt: (next: SplitEditorDto) => {
      confirmed.current = next;
      setData(next);
    },
  };
}

export type SplitEditor = ReturnType<typeof useSplitEditor>;
