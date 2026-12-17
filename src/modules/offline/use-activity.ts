'use client';

import * as React from 'react';
import type { ActivityDto } from '@/modules/activity/types';
import { ActivityRead, type ActivitySnapshot } from './activity-read';
import type { ReadStatus } from './progress-read';
import { useOfflineEngine } from './provider';

export type UseActivity = {
  /** The last /api/activity answer (cached on this device, or fresh); null: none yet. */
  data: ActivityDto | null;
  /**
   * loading: nothing cached and the request is on its way. ready: data is current (or being
   * revalidated). offline: no network, data is the cached copy. error: the server failed, or
   * no network and nothing cached. (Never not_found: /api/activity has no 404.)
   */
  status: ReadStatus;
  /** POST /api/activity/sync, then read again; resolves when both are done. Offline: no-op. */
  sync(): Promise<void>;
  /** A sync() is running. */
  syncing: boolean;
  /** Read again now (the error card's Try again). */
  retry(): void;
};

const LOADING: ActivitySnapshot = { data: null, status: 'loading', syncing: false };
const noSubscribe = () => () => {};
const done = () => Promise.resolve();

/**
 * 3a's data from the nearest OfflineProvider: the cached copy at once, then GET /api/activity
 * (on mount, on `online`, and after a sync batch applied).
 */
export function useActivity(): UseActivity {
  const engine = useOfflineEngine();
  const read = React.useMemo(() => (engine ? new ActivityRead(engine) : null), [engine]);
  React.useEffect(() => read?.start(), [read]);
  const view = React.useSyncExternalStore(
    read ? read.subscribe : noSubscribe,
    read ? read.getView : () => LOADING,
    () => LOADING,
  );
  const sync = React.useMemo(() => (read ? () => read.sync() : done), [read]);
  const retry = React.useCallback(() => void read?.retry(), [read]);
  return { data: view.data, status: view.status, sync, syncing: view.syncing, retry };
}
