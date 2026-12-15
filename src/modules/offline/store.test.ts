import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import { DATE, bootstrap, vid } from './fixtures.test-util';
import { dbName, deleteStores, openStore } from './store';

describe('openStore upgrade from version 1 (M1)', () => {
  it('keeps the queue and failed sets, drops M1 bootstraps, and adds the progress store', async () => {
    const userId = vid();
    const m: Mutation = { type: 'set.delete', mid: vid(), id: vid() };
    const v1 = await openDB(dbName(userId), 1, {
      upgrade(d) {
        d.createObjectStore('bootstrap', { keyPath: 'date' });
        d.createObjectStore('queue', { keyPath: 'mid' });
        d.createObjectStore('failed', { keyPath: 'mid' });
      },
    });
    await v1.put('bootstrap', { date: DATE, data: { date: DATE }, fetchedAt: 'x' });
    await v1.put('queue', { mid: m.mid, seq: 1, mutation: m, attempts: 0 });
    v1.close();

    const store = await openStore(userId);
    const { queue, bootstraps } = await store.load();
    expect(queue.map((q) => q.mid)).toEqual([m.mid]);
    expect(bootstraps).toEqual([]);
    await store.putBootstrap({ date: DATE, data: bootstrap(), fetchedAt: 'y' });
    await store.putCache({ key: 'progress', data: { x: 1 }, fetchedAt: 'y' });
    expect((await store.getCache('progress'))?.data).toEqual({ x: 1 });
    expect((await store.load()).bootstraps).toHaveLength(1);
    store.close();
    await deleteStores(userId);
  });
});
