'use client';

import * as React from 'react';
import { clearOtherUsersData } from './clear';
import type { OfflineEngine } from './engine';
import { registerServiceWorker } from './register-sw';
import { getEngine } from './registry';

const OfflineContext = React.createContext<OfflineEngine | null>(null);

/**
 * Owns the signed-in user's offline store and sync engine (one per user). Mount once around
 * the signed-in app; useToday reads from it. Also registers the service worker.
 */
export function OfflineProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  // No engine on the server render: IndexedDB and the network loop are browser-only.
  const engine = typeof window === 'undefined' ? null : getEngine(userId);

  React.useEffect(() => {
    registerServiceWorker();
  }, []);

  React.useEffect(() => {
    if (!engine) return;
    return engine.start();
  }, [engine]);

  // Signed in as this user: what another user left on this browser goes.
  React.useEffect(() => {
    void clearOtherUsersData(userId);
  }, [userId]);

  return <OfflineContext.Provider value={engine}>{children}</OfflineContext.Provider>;
}

/** The engine of the nearest OfflineProvider (null on the server and outside one). */
export function useOfflineEngine(): OfflineEngine | null {
  return React.useContext(OfflineContext);
}
