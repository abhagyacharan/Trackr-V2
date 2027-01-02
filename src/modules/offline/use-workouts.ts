'use client';

import * as React from 'react';
import { useTodayDate } from '@/modules/today/use-today-date';
import type { LocalSummary } from '@/modules/workouts/local';
import type { WorkoutDto, WorkoutKind, WorkoutRow } from '@/modules/workouts/types';
import type { ReadStatus } from './progress-read';
import { useOfflineEngine } from './provider';
import type { TodayStatus } from './types';
import type { RefusedWorkout, WorkoutView } from './workout-book';
import {
  warmWorkouts,
  WorkoutListRead,
  WorkoutSummaryRead,
  type WorkoutListView,
  type WorkoutSummaryView,
} from './workouts-read';

export type UseWorkout = {
  /** The running activity (this device's changes included), whatever day it started; null: none. */
  running: WorkoutDto | null;
  /** Its name: the user's own, else the split day of its date (Push; before the first set, the planned one), else the kind. */
  title: string | null;
  /** The last set logged inside it (ISO). */
  lastSetAt: string | null;
  /** The last set it can end at (24 hours at most, ISO): what "Still going?" offers. */
  endAt: string | null;
  /** The last "Keep going" for it (ISO): pass it to needsStillGoing. */
  keptAt: string | null;
  /**
   * The server refused a change for good (a start from a clock that runs ahead, for example) and
   * `running` is what the server has: tell the user, then dismissRefused().
   */
  refused: RefusedWorkout | null;
  /** loading: not known yet whether one runs. offline and error: `running` is the last known. */
  status: TodayStatus;
  /** Starts one now; one that still runs ends at its last set. */
  start(kind: WorkoutKind): Promise<WorkoutDto>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** Ends it now, or at `at`; resolves to its id. Rejects when none runs. */
  finish(at?: string): Promise<string>;
  /** Runs again, as it was before finish(). */
  undoFinish(id: string): Promise<void>;
  /** False when nothing changed: the end is not after the start, or the workout is unknown. */
  setTimes(id: string, startedAt: string, endedAt: string): Promise<boolean>;
  /** Another name, and the split day its date counts as (rename.ts); false when it is unknown. */
  rename(id: string, name: string | null, splitDayId?: string | null): Promise<boolean>;
  /** Another session of its date is named by the split, so a rename leaves that day alone. */
  sharesDay(w: Pick<WorkoutDto, 'id' | 'date'>): boolean;
  /** Deletes it, running or finished; its sets stay. */
  remove(id: string): Promise<void>;
  /** "Keep going": not asked again for 4 hours (kept on this device). */
  keepGoing(): void;
  dismissRefused(): void;
};

export type UseWorkouts = {
  /** Finished activities, newest first, with this device's unsynced changes. */
  items: WorkoutRow[];
  status: ReadStatus;
  loadMore(): void;
  hasMore: boolean;
  loadingMore: boolean;
  /** Read again now. */
  retry(): void;
};

export type UseWorkoutSummary = {
  /** The server's summary, or one made on this device until the server has the workout. */
  data: LocalSummary | null;
  /** not_found: missing, not the user's, or deleted (also when the delete still waits to sync). */
  status: ReadStatus;
  /** Check now: ask Google for the latest, then read again. Offline: no-op. */
  refresh(): Promise<void>;
  refreshing: boolean;
  /** Read again now. */
  retry(): void;
};

const NONE: WorkoutView = {
  running: null,
  title: null,
  lastSetAt: null,
  endAt: null,
  keptAt: null,
  refused: null,
  status: 'loading',
  timeZone: 'UTC',
};
const NO_LIST: WorkoutListView = {
  items: [],
  status: 'loading',
  hasMore: false,
  loadingMore: false,
};
const NO_SUMMARY: WorkoutSummaryView = { data: null, status: 'loading', refreshing: false };

const noSubscribe = () => () => {};
/** Today's copy younger than this is not loaded again only to know what runs. */
const FRESH_MS = 60_000;

const missing = () => Promise.reject(new Error('No OfflineProvider'));

/**
 * The running activity and its controls, from the nearest OfflineProvider. Works with no network
 * and after a reload; every caller sees the same one. It renders again only when one of its
 * values changes (the caller ticks its own clocks from the saved times), and keeps today's
 * bootstrap fresh, which is how an end or a start on another device gets here.
 */
export function useWorkout(): UseWorkout {
  const engine = useOfflineEngine();
  const view = React.useSyncExternalStore(
    engine ? engine.subscribe : noSubscribe,
    () => (engine ? engine.workouts.view() : NONE),
    () => NONE,
  );
  const { running } = view;

  const today = useTodayDate('', view.timeZone);
  React.useEffect(() => {
    if (!engine || !today) return;
    return engine.watch(today, FRESH_MS);
  }, [engine, today]);
  // After midnight: the day it started has its name and its first sets.
  const startDay = running && running.date !== today ? running.date : null;
  React.useEffect(() => {
    if (!engine || !startDay) return;
    return engine.watch(startDay, FRESH_MS);
  }, [engine, startDay]);

  // Back in front: another tab may have changed it.
  React.useEffect(() => {
    if (!engine) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void engine.refreshFromStore();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [engine]);

  const actions = React.useMemo(() => {
    const book = engine?.workouts;
    return {
      start: (kind: WorkoutKind) => {
        if (!engine || !book) return missing();
        const started = book.start(kind);
        void started.then(() => warmWorkouts(engine)).catch(() => undefined);
        return started;
      },
      pause: () => book?.pause() ?? missing(),
      resume: () => book?.resume() ?? missing(),
      finish: (at?: string) => book?.finish(at) ?? missing(),
      undoFinish: (id: string) => book?.undoFinish(id) ?? missing(),
      setTimes: (id: string, startedAt: string, endedAt: string) =>
        book?.setTimes(id, startedAt, endedAt) ?? missing(),
      rename: (id: string, name: string | null, splitDayId?: string | null) =>
        book?.rename(id, name, splitDayId) ?? missing(),
      sharesDay: (w: Pick<WorkoutDto, 'id' | 'date'>) => book?.sharesDay(w) ?? false,
      remove: (id: string) => book?.remove(id) ?? missing(),
      keepGoing: () => book?.keepGoing(),
      dismissRefused: () => book?.dismissRefused(),
    };
  }, [engine]);

  const { title, lastSetAt, endAt, keptAt, refused, status } = view;
  return { running, title, lastSetAt, endAt, keptAt, refused, status, ...actions };
}

/** Follows a read and the engine's queue. */
function useRead<V>(
  read: { start(): () => void; subscribe(fn: () => void): () => void; getView(): V } | null,
  none: V,
): V {
  const engine = useOfflineEngine();
  React.useEffect(() => read?.start(), [read]);
  const subscribe = React.useCallback(
    (fn: () => void) => {
      const offs = [read?.subscribe(fn), engine?.subscribe(fn)];
      return () => offs.forEach((off) => off?.());
    },
    [read, engine],
  );
  return React.useSyncExternalStore(subscribe, read ? read.getView : () => none, () => none);
}

/** The past activities (3a's last three, 3e): the cached first page at once, then the server's. */
export function useWorkouts(): UseWorkouts {
  const engine = useOfflineEngine();
  const read = React.useMemo(() => (engine ? new WorkoutListRead(engine) : null), [engine]);
  const view = useRead(read, NO_LIST);
  const loadMore = React.useCallback(() => void read?.loadMore(), [read]);
  const retry = React.useCallback(() => void read?.retry(), [read]);
  return { ...view, loadMore, retry };
}

/** One activity's summary (3d), right after the finish too, with or without a network. */
export function useWorkoutSummary(id: string): UseWorkoutSummary {
  const engine = useOfflineEngine();
  const read = React.useMemo(
    () => (engine ? new WorkoutSummaryRead(engine, id) : null),
    [engine, id],
  );
  const view = useRead(read, NO_SUMMARY);
  const refresh = React.useCallback(() => read?.refresh() ?? Promise.resolve(), [read]);
  const retry = React.useCallback(() => void read?.retry(), [read]);
  return { ...view, refresh, retry };
}
