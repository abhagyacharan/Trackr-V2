'use client';

import * as React from 'react';
import { toast } from '@/components/ui/sonner';
import type { HabitDto, HabitLists } from '@/modules/progress/types';
import {
  createHabit,
  renameHabit,
  reorderHabits,
  setHabitArchived,
} from '@/modules/habits/actions';

export type EditResult = { ok: true } | { ok: false; error: string };
type ActionResult = { ok: true; data: HabitLists } | { ok: false; error: string };

const OFFLINE = "Couldn't reach Trackr. Check your connection and try again.";

/** Habits with a new `position` for each place in the list. */
const renumber = (list: HabitDto[]): HabitDto[] => list.map((h, position) => ({ ...h, position }));

/**
 * State of 4d. Reordering and archiving show at once and are sent one after another; adding and
 * renaming wait for the server (they can be refused with a message under the field). The
 * server's answer (both lists) replaces the state when nothing else is waiting. A refused or
 * failed change goes back to the last saved state with a toast.
 */
export function useHabitsEditor(initial: HabitLists) {
  const [lists, setLists] = React.useState(initial);
  const [status, setStatus] = React.useState<'idle' | 'saving' | 'saved'>('idle');
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmed = React.useRef(initial);
  const inFlight = React.useRef(0);
  const tail = React.useRef<Promise<unknown>>(Promise.resolve());

  /** Runs `call` after the earlier ones; `show` is the change to show at once, if any. */
  const send = React.useCallback(
    (
      call: () => Promise<ActionResult>,
      show: ((l: HabitLists) => HabitLists) | null,
      failTitle: string,
      quiet = false,
    ): Promise<EditResult> => {
      if (show) setLists(show);
      inFlight.current += 1;
      if (timer.current) clearTimeout(timer.current);
      setStatus('saving');
      const run = async (): Promise<EditResult> => {
        try {
          const res = await call();
          if (res.ok) {
            confirmed.current = res.data;
            if (inFlight.current === 1) setLists(res.data);
            return { ok: true };
          }
          setLists(confirmed.current);
          if (!quiet) toast.error(failTitle, { description: res.error });
          return { ok: false, error: res.error };
        } catch {
          setLists(confirmed.current);
          if (!quiet) toast.error(failTitle, { description: OFFLINE });
          return { ok: false, error: OFFLINE };
        } finally {
          inFlight.current -= 1;
          if (inFlight.current === 0) {
            setStatus('saved');
            timer.current = setTimeout(() => setStatus('idle'), 1600);
          }
        }
      };
      const p = tail.current.then(run);
      tail.current = p;
      return p;
    },
    [],
  );

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const reorder = (ids: string[]) =>
    send(
      () => reorderHabits({ ids }),
      (l) => {
        const byId = new Map(l.active.map((h) => [h.id, h]));
        const ordered = ids.flatMap((id) => byId.get(id) ?? []);
        return { ...l, active: renumber(ordered) };
      },
      "Couldn't save the new order",
    );

  return {
    active: lists.active,
    archived: lists.archived,
    /** "Saving…" while changes are on their way, "Saved" for a moment after. */
    status,
    /** Adds a habit (an archived one of that name comes back). Errors are for the field. */
    add: (name: string) => send(() => createHabit({ name }), null, "Couldn't add the habit", true),
    /** Renames a habit. Errors are for the field. */
    rename: (id: string, name: string) =>
      send(() => renameHabit({ id, name }), null, "Couldn't rename the habit", true),
    reorder,
    archive: (id: string) =>
      send(
        () => setHabitArchived({ id, archived: true }),
        (l) => {
          const h = l.active.find((x) => x.id === id);
          if (!h) return l;
          return {
            active: renumber(l.active.filter((x) => x.id !== id)),
            archived: [{ ...h, archived: true }, ...l.archived],
          };
        },
        "Couldn't archive the habit",
      ),
    /** Brings an archived habit back: at `position` (Undo) or at the end. */
    restore: (id: string, position?: number) =>
      send(
        () => setHabitArchived({ id, archived: false, position }),
        null,
        "Couldn't bring the habit back",
      ),
  };
}

export type HabitsEditor = ReturnType<typeof useHabitsEditor>;
