'use client';

import * as React from 'react';
import { newId } from '@/lib/id';
import type { TodayBootstrap } from '@/modules/today/types';
import type { TodayView } from './engine';
import { useOfflineEngine } from './provider';
import type { LogSetInput, LogSetResult, TodayStatus } from './types';

export type UseToday = {
  /** The cached bootstrap for the date with the queued writes applied on top (null: none yet). */
  data: TodayBootstrap | null;
  /**
   * loading: nothing cached yet and /api/today is on its way. ready: data is current (or
   * being revalidated). offline: no network (data is the cached copy, or null). error: the
   * server answered with an error, or the session ended (see `signedOut`).
   */
  status: TodayStatus;
  /** When the shown bootstrap was fetched (ISO), for "as of 07:40" offline; null: unknown. */
  fetchedAt: string | null;
  /** Writes waiting to sync ("N waiting to sync"). */
  pending: number;
  /** Sets with a write waiting to sync (the per-set waiting icon). */
  pendingIds: Set<string>;
  /** Sets the server rejected (marked "sync failed"; retry() sends them again). */
  failedIds: Set<string>;
  /** Added in wp4: the session ended (401). Syncing stopped; the queue is kept. */
  signedOut: boolean;
  /** Save a set (new, or an edit when `id` is given). Returns its id and the PR preview. */
  logSet(input: LogSetInput): LogSetResult;
  deleteSet(id: string): void;
  /** Within the Undo toast: bring a deleted set back. */
  undoDelete(id: string): void;
  /** Choose the split day for this date (null clears the choice). */
  chooseDay(dayId: string | null): void;
  /** Tick (done) or untick a habit for this date; shows at once and syncs like a set. */
  tickHabit(habitId: string, done: boolean): void;
  /** Reload, and send the queue and the failed sets again now. */
  retry(): void;
};

const LOADING: TodayView = {
  data: null,
  status: 'loading',
  pending: 0,
  pendingIds: new Set(),
  failedIds: new Set(),
  fetchedAt: null,
  signedOut: false,
};

const noSubscribe = () => () => {};

/**
 * Today's data for `date` (floating, YYYY-MM-DD) and the logging writes, from the nearest
 * OfflineProvider. Works offline from the cache; online it revalidates from /api/today.
 */
export function useToday(date: string): UseToday {
  const engine = useOfflineEngine();
  const view = React.useSyncExternalStore(
    engine ? engine.subscribe : noSubscribe,
    () => (engine ? engine.view(date) : LOADING),
    () => LOADING,
  );

  React.useEffect(() => {
    if (!engine) return;
    return engine.watch(date);
  }, [engine, date]);

  const logSet = React.useCallback(
    (input: LogSetInput): LogSetResult =>
      engine
        ? engine.logSet(input)
        : { id: input.id ?? newId(), preview: { prKind: null, firstLog: false } },
    [engine],
  );
  const deleteSet = React.useCallback((id: string) => engine?.deleteSet(id), [engine]);
  const undoDelete = React.useCallback((id: string) => engine?.undoDelete(id), [engine]);
  const chooseDay = React.useCallback(
    (dayId: string | null) => engine?.chooseDay(date, dayId),
    [engine, date],
  );
  const tickHabit = React.useCallback(
    (habitId: string, done: boolean) => engine?.tickHabit(date, habitId, done),
    [engine, date],
  );
  const retry = React.useCallback(() => void engine?.retry(), [engine]);

  return { ...view, logSet, deleteSet, undoDelete, chooseDay, tickHabit, retry };
}

/**
 * Today's Ready card waits for last night (spec m7-insights §1): once per mount (one Today
 * visit), when the server's own answer for `date` says `waiting` and the network is up, ask
 * Google for the latest days (engine.catchUpHealth: POST /api/activity/sync, rate limited on
 * the server) and load Today again when it synced. Never more than one call per visit, so a
 * night that is still not there does not loop. A cached copy alone does not trigger it.
 */
export function useHealthCatchUp(
  date: string,
  today: Pick<UseToday, 'data' | 'status' | 'fetchedAt'>,
) {
  const engine = useOfflineEngine();
  const tried = React.useRef(false);
  const waiting = today.status === 'ready' && today.data?.ready?.state === 'waiting';
  const { fetchedAt } = today;
  React.useEffect(() => {
    if (!engine || !waiting || tried.current) return;
    if (!engine.isOnline() || !engine.loadedFresh(date)) return;
    tried.current = true;
    void engine.catchUpHealth(date);
  }, [engine, date, waiting, fetchedAt]);
}
