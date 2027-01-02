// Clearing offline data (spec m1-core-loop §3, m2-progress-habits Q2). The IndexedDB store
// holds the cached bootstraps, the queue, the failed sets and the cached progress reads; the
// service worker's pages hold the user's own Today. Sign-out clears them, but never silently
// throws away anything that has not synced (sets, day choices, habit ticks).
import { NEXT_PAGES_CACHE, PAGES_CACHE } from './constants';
import type { OfflineEngine, Unsynced } from './engine';
import { peekEngines, takeEngines, takeOtherEngines } from './registry';
import { deleteStores, deleteStoresByName, openStore, otherUserStores } from './store';

/** How long sign-out tries a last sync of the queue, and waits for the databases to go. */
const LAST_SYNC_MS = 3_000;
const DELETE_MS = 3_000;

const within = <T>(p: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

const deletePages = async () => {
  if (typeof caches === 'undefined') return;
  for (const name of [PAGES_CACHE, NEXT_PAGES_CACHE]) await caches.delete(name).catch(() => false);
};

export type ClearResult = Unsynced & {
  /** False: something has not synced, so nothing was deleted (unless `force`). */
  cleared: boolean;
};

/** A last sync, then what is still unsynced (from memory if even that does not answer). */
async function lastSync(e: OfflineEngine): Promise<Unsynced> {
  const r = await within(
    e.flush(LAST_SYNC_MS).catch(() => e.unsyncedNow()),
    LAST_SYNC_MS + 1_500,
  );
  return r ?? e.unsyncedNow();
}

/** Unsynced work of a user with no live engine on this page, read from their database. */
async function storedUnsynced(userId: string): Promise<Unsynced> {
  const store = await openStore(userId);
  try {
    const { queue, failed } = await store.load();
    return {
      pending: queue.filter((q) => q.mutation.type !== 'exercise.adopt').length,
      failed: failed.length,
    };
  } finally {
    store.close();
  }
}

/**
 * Sign-out's first step: a last sync of everything waiting (backoff dropped), deleting
 * nothing. `pending`: still waiting (the network did not take it; sign-out must stop);
 * `failed`: sets the server rejected (they may be dropped once the user agrees).
 * Never throws: storage that cannot be read has nothing in it to lose.
 */
export async function syncBeforeSignOut(userId: string): Promise<Unsynced> {
  const total: Unsynced = { pending: 0, failed: 0 };
  try {
    const live = peekEngines(userId);
    const counts = await Promise.all(live.map(lastSync));
    if (live.length === 0) counts.push(await storedUnsynced(userId).catch(() => total));
    for (const c of counts) {
      total.pending += c.pending;
      total.failed += c.failed;
    }
  } catch {
    // storage unavailable: nothing to lose
  }
  return total;
}

/**
 * Sign-out's clear for `userId` (every user on this browser when not given).
 * First a last sync, with any backoff dropped. If sets are still waiting or failed, nothing is
 * deleted and `cleared` is false, so the caller can ask; `force` deletes them anyway, and
 * `dropFailed` deletes when only server-rejected sets are left (never anything still waiting).
 * Otherwise the engine stops, and the database and the cached pages are deleted.
 * Never throws: storage that cannot be read has nothing in it to lose.
 */
export async function clearOfflineData(
  userId?: string,
  opts: { force?: boolean; dropFailed?: boolean } = {},
): Promise<ClearResult> {
  const total: Unsynced = { pending: 0, failed: 0 };
  try {
    const live = peekEngines(userId);
    const counts = await Promise.all(live.map(lastSync));
    if (userId && live.length === 0) counts.push(await storedUnsynced(userId).catch(() => total));
    for (const c of counts) {
      total.pending += c.pending;
      total.failed += c.failed;
    }
    const keep = opts.force
      ? false
      : opts.dropFailed
        ? total.pending > 0
        : total.pending + total.failed > 0;
    if (keep) return { cleared: false, ...total };

    const engines = takeEngines(userId);
    await Promise.all(engines.map((e) => e.close().catch(() => undefined)));
    await within(
      deleteStores(userId).catch(() => undefined),
      DELETE_MS,
    );
    await deletePages();
  } catch {
    // storage unavailable: nothing to clear
  }
  return { cleared: true, ...total };
}

/**
 * On sign-in: delete the offline data other users left on this browser (their databases and
 * the cached pages, which were theirs). Only where indexedDB.databases() can list them.
 */
export async function clearOtherUsersData(userId: string): Promise<void> {
  try {
    const names = await otherUserStores(userId);
    if (!names || names.length === 0) return;
    const engines = takeOtherEngines(userId);
    await Promise.all(engines.map((e) => e.close().catch(() => undefined)));
    await within(deleteStoresByName(names), DELETE_MS);
    await deletePages();
  } catch {
    // cannot list or delete: leave it
  }
}
