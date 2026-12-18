'use client';

import * as React from 'react';
import type { LiftDto, LiftRange, ProgressDto } from '@/modules/progress/types';
import { LiftRead, ProgressRead, warmLifts, type ReadSnapshot } from './progress-read';
import { useOfflineEngine } from './provider';

export type UseProgress = {
  /** The last /api/progress answer (cached on this device, or fresh); null: none yet. */
  data: ProgressDto | null;
  /**
   * loading: nothing cached and the request is on its way. ready: data is current (or being
   * revalidated). offline: no network, data is the cached copy. error: the server failed, or
   * no network and nothing cached.
   */
  status: 'loading' | 'ready' | 'offline' | 'error';
  /** Fetch again now. */
  retry(): void;
};

export type UseLift = {
  /** The lift with every history page loaded so far; null: none yet, or not found. */
  data: LiftDto | null;
  /** As useProgress, plus not_found: not the user's exercise (or gone): show 9a. */
  status: 'loading' | 'ready' | 'offline' | 'error' | 'not_found';
  /** Load the next 20 days of history (no-op without `data.nextCursor` or while loading). */
  loadMore(): void;
  loadingMore: boolean;
  /** When the shown lift was fetched (ISO), for "as of 07:40" offline; null: unknown. */
  fetchedAt: string | null;
  retry(): void;
};

const LOADING: ReadSnapshot<never> = {
  data: null,
  status: 'loading',
  loadingMore: false,
  fetchedAt: null,
};
const noSubscribe = () => () => {};

function useRead<T, R extends ProgressRead | LiftRead>(read: R | null): ReadSnapshot<T> {
  React.useEffect(() => read?.start(), [read]);
  return React.useSyncExternalStore(
    read ? read.subscribe : noSubscribe,
    () => (read ? (read.snapshot as ReadSnapshot<T>) : LOADING),
    () => LOADING,
  );
}

/**
 * 2a's data from the nearest OfflineProvider: the cached copy at once, then GET
 * /api/progress (on mount, on `online`, and after a sync batch applied).
 */
export function useProgress(): UseProgress {
  const engine = useOfflineEngine();
  const read = React.useMemo(() => (engine ? new ProgressRead(engine) : null), [engine]);
  const snap = useRead<ProgressDto, ProgressRead>(read);
  const retry = React.useCallback(() => void read?.retry(), [read]);
  // /api/progress has no 404 of its own: ProgressRead reads one as an error.
  const status = snap.status === 'not_found' ? 'error' : snap.status;
  return { data: snap.data, status, retry };
}

/**
 * 2b's data for one exercise and range: the cached first page at once, then GET
 * /api/progress/[exerciseId]?range= (on mount, on `online`, and after a sync batch applied).
 */
export function useLift(exerciseId: string, range: LiftRange): UseLift {
  const engine = useOfflineEngine();
  const read = React.useMemo(
    () => (engine ? new LiftRead(engine, exerciseId, range) : null),
    [engine, exerciseId, range],
  );
  const snap = useRead<LiftDto, LiftRead>(read);
  const loadMore = React.useCallback(() => void read?.loadMore(), [read]);
  const retry = React.useCallback(() => void read?.retry(), [read]);
  return {
    data: snap.data,
    status: snap.status,
    loadingMore: snap.loadingMore,
    fetchedAt: snap.fetchedAt,
    loadMore,
    retry,
  };
}

/**
 * A stable function that keeps these lifts' 2b data cached for offline (warmLifts): 2a calls
 * it with the lifts whose pages it warms. No-op without an OfflineProvider.
 */
export function useWarmLifts(): (exerciseIds: readonly string[]) => void {
  const engine = useOfflineEngine();
  return React.useCallback(
    (exerciseIds: readonly string[]) => {
      if (engine) void warmLifts(engine, exerciseIds);
    },
    [engine],
  );
}
