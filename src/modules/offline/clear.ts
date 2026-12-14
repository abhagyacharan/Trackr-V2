// Sign-out clears the user's offline data (spec m1-core-loop §3): the IndexedDB store (cached
// bootstraps, the queue, failed sets) and the pages the service worker kept for offline use,
// which hold the user's own Today.
import { PAGES_CACHE } from './constants';
import { takeEngines } from './registry';
import { deleteStores } from './store';

/** How long sign-out waits for a last sync of the queue, and for the databases to go. */
const LAST_SYNC_MS = 3_000;
const DELETE_MS = 3_000;

const within = (p: Promise<unknown>, ms: number) =>
  Promise.race([p.then(() => undefined), new Promise<void>((r) => setTimeout(r, ms))]);

/**
 * Deletes the offline data of `userId` (or of every user on this browser when not given).
 * A live engine first gets one short chance to send its queue (when online), then stops.
 * Never throws: sign-out goes on even if storage is unavailable.
 */
export async function clearOfflineData(userId?: string): Promise<void> {
  try {
    const engines = takeEngines(userId);
    await within(
      Promise.all(engines.map((e) => e.flush(LAST_SYNC_MS).catch(() => undefined))),
      LAST_SYNC_MS + 500,
    );
    await Promise.all(engines.map((e) => e.close().catch(() => undefined)));
    await within(
      deleteStores(userId).catch(() => undefined),
      DELETE_MS,
    );
    if (typeof caches !== 'undefined') await caches.delete(PAGES_CACHE).catch(() => false);
  } catch {
    // storage unavailable: nothing to clear
  }
}
