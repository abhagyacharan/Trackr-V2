'use client';

import * as React from 'react';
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

  return <OfflineContext.Provider value={engine}>{children}</OfflineContext.Provider>;
}

/** The engine of the nearest OfflineProvider (null on the server and outside one). */
export function useOfflineEngine(): OfflineEngine | null {
  return React.useContext(OfflineContext);
}
