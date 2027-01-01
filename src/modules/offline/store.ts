// The offline store: one IndexedDB database per signed-in user (spec m1-core-loop §3).
// - bootstrap: the last /api/today answer per date
// - queue: mutations waiting for POST /api/sync, in order (seq), with their attempt count
// - failed: set.upserts the server rejected, for the "sync failed" mark and Retry
// - progress: the last /api/progress and /api/progress/[id] answers (version 2, M2), by key;
//   also 3a's (`activity`) and M8's: `workouts` (the list), `workout:<id>` (summaries) and
//   `workouts-local` (workout-book.ts). New keys need no new version.
// Writes are per record (never "clear and rewrite"), so two tabs of the same user cannot
// erase each other's queued mutations.
//
// Versions: 1 (M1) → 2 (M2) adds `progress`. M1 bootstraps are kept and read through
// normalizeBootstrap (no habits, week or daysPerWeek in them). Every connection closes when
// another one asks for a newer version (`blocking`); an M1 tab still open does the same (its
// code has the same handler), then works from memory, as M1 does without IndexedDB. If an
// older connection still holds on (`blocked`), opening gives up after BLOCKED_MS and the
// engine works from memory rather than wait for ever.
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_TARGET, weekStart } from '@/modules/progress/streak';
import type { TodayBootstrap } from '@/modules/today/types';
import type { BootstrapRecord, CacheRecord, FailedItem, QueueItem } from './types';

export const DB_PREFIX = 'trackr-offline-';
const VERSION = 2;

/** The database name for a user. */
export const dbName = (userId: string) => `${DB_PREFIX}${userId}`;

interface OfflineDB extends DBSchema {
  bootstrap: { key: string; value: BootstrapRecord };
  queue: { key: string; value: QueueItem };
  failed: { key: string; value: FailedItem };
  progress: { key: string; value: CacheRecord };
}

export type OfflineStore = {
  load(): Promise<{ queue: QueueItem[]; failed: FailedItem[]; bootstraps: BootstrapRecord[] }>;
  putQueue(items: readonly QueueItem[]): Promise<void>;
  /** Rewrites queued items that are still stored; ones another tab removed stay removed. */
  updateQueue(items: readonly QueueItem[]): Promise<void>;
  deleteQueue(mids: readonly string[]): Promise<void>;
  putFailed(items: readonly FailedItem[]): Promise<void>;
  deleteFailed(mids: readonly string[]): Promise<void>;
  putBootstrap(record: BootstrapRecord): Promise<void>;
  getCache(key: string): Promise<CacheRecord | undefined>;
  putCache(record: CacheRecord): Promise<void>;
  deleteCache(key: string): Promise<void>;
  /** Deletes the records whose key starts with `prefix`, but the `keep` fetched last; their keys. */
  trimCache(prefix: string, keep: number): Promise<string[]>;
  close(): void;
};

/** How long opening waits for an older connection that will not close. */
export const BLOCKED_MS = 3_000;

/**
 * A cached bootstrap in today's shape. M1 saved them without `habits`, `week` and
 * `profile.daysPerWeek`: no habits, this date's week with this date as a gym day when it has
 * sets, no streak before it (the next /api/today replaces it), the default target.
 */
export function normalizeBootstrap(data: TodayBootstrap): TodayBootstrap {
  const old = data as Partial<TodayBootstrap> & Pick<TodayBootstrap, 'date' | 'todaySets'>;
  const banners = {
    ...data.banners,
    fitbitReconnect: (data.banners as Partial<TodayBootstrap['banners']>)?.fitbitReconnect ?? false,
  };
  // M7: older copies have no `ready` (no card until the next /api/today).
  const ready = old.ready ?? null;
  // M8: older copies have no `workout` (none runs).
  const workout = old.workout ?? null;
  if (old.habits && old.week && typeof old.profile?.daysPerWeek === 'number') {
    return data.banners?.fitbitReconnect === undefined ||
      old.ready === undefined ||
      old.workout === undefined
      ? { ...data, banners, ready, workout }
      : data;
  }
  const start = weekStart(data.date);
  const gymDates = [...new Set((old.todaySets ?? []).map((s) => s.date))]
    .filter((d) => d >= start && weekStart(d) === start)
    .sort();
  return {
    ...data,
    banners,
    ready,
    workout,
    profile: { ...data.profile, daysPerWeek: old.profile?.daysPerWeek ?? DEFAULT_TARGET },
    habits: old.habits ?? [],
    week: old.week ?? { start, gymDates, streakBefore: 0 },
  };
}

/** Opens (and creates on first use) the user's offline database. */
export async function openStore(
  userId: string,
  opts: { blockedMs?: number } = {},
): Promise<OfflineStore> {
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  let onBlocked: (e: Error) => void = () => {};
  const blocked = new Promise<never>((_, reject) => {
    onBlocked = reject;
  });
  const opening = openDB<OfflineDB>(dbName(userId), VERSION, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('bootstrap', { keyPath: 'date' });
        d.createObjectStore('queue', { keyPath: 'mid' });
        d.createObjectStore('failed', { keyPath: 'mid' });
      }
      // 1 → 2: the M1 bootstraps stay (normalizeBootstrap reads them); the queue too.
      if (oldVersion < 2) d.createObjectStore('progress', { keyPath: 'key' });
    },
    // An older connection (another tab) has not closed for the upgrade yet.
    blocked() {
      giveUp ??= setTimeout(() => {
        onBlocked(new Error('offline database blocked by an older tab'));
        // If it opens after all, nobody holds it: close it.
        opening.then((late) => late.close()).catch(() => undefined);
      }, opts.blockedMs ?? BLOCKED_MS);
    },
    // Another tab wants to delete or upgrade the database (sign-out, a newer version): let it.
    blocking() {
      db.close();
    },
  });
  let db: IDBPDatabase<OfflineDB>;
  try {
    db = await Promise.race([opening, blocked]);
  } finally {
    if (giveUp) clearTimeout(giveUp);
  }
  rememberDb(dbName(userId));

  return {
    async load() {
      const tx = db.transaction(['queue', 'failed', 'bootstrap'], 'readonly');
      const [queue, failed, bootstraps] = await Promise.all([
        tx.objectStore('queue').getAll(),
        tx.objectStore('failed').getAll(),
        tx.objectStore('bootstrap').getAll(),
      ]);
      await tx.done;
      queue.sort((a, b) => a.seq - b.seq);
      return {
        queue,
        failed,
        bootstraps: bootstraps.map((b) => ({ ...b, data: normalizeBootstrap(b.data) })),
      };
    },
    async putQueue(items) {
      if (items.length === 0) return;
      const tx = db.transaction('queue', 'readwrite');
      await Promise.all([...items.map((i) => tx.store.put(i)), tx.done]);
    },
    async updateQueue(items) {
      if (items.length === 0) return;
      const tx = db.transaction('queue', 'readwrite');
      await Promise.all([
        ...items.map(async (i) => {
          if ((await tx.store.getKey(i.mid)) !== undefined) await tx.store.put(i);
        }),
        tx.done,
      ]);
    },
    async deleteQueue(mids) {
      if (mids.length === 0) return;
      const tx = db.transaction('queue', 'readwrite');
      await Promise.all([...mids.map((m) => tx.store.delete(m)), tx.done]);
    },
    async putFailed(items) {
      if (items.length === 0) return;
      const tx = db.transaction('failed', 'readwrite');
      await Promise.all([...items.map((i) => tx.store.put(i)), tx.done]);
    },
    async deleteFailed(mids) {
      if (mids.length === 0) return;
      const tx = db.transaction('failed', 'readwrite');
      await Promise.all([...mids.map((m) => tx.store.delete(m)), tx.done]);
    },
    async putBootstrap(record) {
      await db.put('bootstrap', record);
    },
    async getCache(key) {
      return db.get('progress', key);
    },
    async putCache(record) {
      await db.put('progress', record);
    },
    async deleteCache(key) {
      await db.delete('progress', key);
    },
    async trimCache(prefix, keep) {
      const tx = db.transaction('progress', 'readwrite');
      const all = await tx.store.getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      const gone = all
        .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))
        .slice(keep)
        .map((r) => r.key);
      await Promise.all([...gone.map((k) => tx.store.delete(k)), tx.done]);
      return gone;
    },
    close() {
      db.close();
    },
  };
}

// Names of the databases this browser has opened, for clearing every user's data when
// indexedDB.databases() is missing (older Safari).
const KNOWN_KEY = 'trackr-offline-dbs';

/** The page's localStorage; undefined outside a browser (Node warns on touching its own). */
const storage = (): Storage | undefined =>
  typeof window === 'undefined' ? undefined : window.localStorage;

function knownDbs(): string[] {
  try {
    const raw = storage()?.getItem(KNOWN_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function rememberDb(name: string) {
  try {
    const list = knownDbs();
    if (!list.includes(name)) storage()?.setItem(KNOWN_KEY, JSON.stringify([...list, name]));
  } catch {
    // private mode or no storage: databases() still finds them where it exists
  }
}

/** Deletes the user's offline database, or every user's when `userId` is not given. */
export async function deleteStores(userId?: string): Promise<void> {
  let names: string[];
  if (userId) {
    names = [dbName(userId)];
  } else {
    const found = new Set(knownDbs());
    try {
      for (const d of (await indexedDB.databases?.()) ?? []) {
        if (d.name?.startsWith(DB_PREFIX)) found.add(d.name);
      }
    } catch {
      // databases() not supported: the remembered names are all we have
    }
    names = [...found];
  }
  await Promise.all(names.map((n) => deleteDB(n)));
  try {
    const keep = knownDbs().filter((n) => !names.includes(n));
    if (keep.length) storage()?.setItem(KNOWN_KEY, JSON.stringify(keep));
    else storage()?.removeItem(KNOWN_KEY);
  } catch {
    // nothing to tidy
  }
}

/**
 * The offline databases of users other than `userId`, from indexedDB.databases(); null when
 * this browser cannot list databases (then nothing is cleared).
 */
export async function otherUserStores(userId: string): Promise<string[] | null> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return null;
  const mine = dbName(userId);
  const all = await indexedDB.databases();
  return all
    .map((d) => d.name)
    .filter((n): n is string => !!n && n.startsWith(DB_PREFIX) && n !== mine);
}

/** Deletes these offline databases by name. */
export async function deleteStoresByName(names: readonly string[]): Promise<void> {
  await Promise.all(names.map((n) => deleteDB(n)));
  try {
    const keep = knownDbs().filter((n) => !names.includes(n));
    if (keep.length) storage()?.setItem(KNOWN_KEY, JSON.stringify(keep));
    else storage()?.removeItem(KNOWN_KEY);
  } catch {
    // nothing to tidy
  }
}
