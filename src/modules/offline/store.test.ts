import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import type { TodayBootstrap } from '@/modules/today/types';
import { OfflineEngine } from './engine';
import { DATE, bootstrap, exercise, setDto, vid } from './fixtures.test-util';
import { dbName, deleteStores, normalizeBootstrap, openStore } from './store';

/** A bootstrap as M1 saved it: no habits, no week, no daysPerWeek. */
function m1Bootstrap(over: Partial<TodayBootstrap> = {}): TodayBootstrap {
  const full: Partial<TodayBootstrap> = { ...bootstrap(over) };
  delete full.habits;
  delete full.week;
  return { ...full, profile: { units: 'kg', timeZone: 'Europe/London' } } as TodayBootstrap;
}

async function makeV1(userId: string) {
  return openDB(dbName(userId), 1, {
    upgrade(d) {
      d.createObjectStore('bootstrap', { keyPath: 'date' });
      d.createObjectStore('queue', { keyPath: 'mid' });
      d.createObjectStore('failed', { keyPath: 'mid' });
    },
  });
}

describe('normalizeBootstrap', () => {
  it('fills an M1 bootstrap: no habits, its week with the date when it has sets, default target', () => {
    const ex = exercise();
    const wed = '2026-12-16';
    const out = normalizeBootstrap(
      m1Bootstrap({ date: wed, todaySets: [setDto({ exerciseId: ex.id, date: wed })] }),
    );
    expect(out.habits).toEqual([]);
    expect(out.week).toEqual({ start: '2026-12-14', gymDates: [wed], streakBefore: 0 });
    expect(out.profile).toEqual({ units: 'kg', timeZone: 'Europe/London', daysPerWeek: 3 });
    expect(normalizeBootstrap(m1Bootstrap({ date: wed })).week.gymDates).toEqual([]);
  });

  it('leaves a current bootstrap as it is', () => {
    const b = bootstrap();
    expect(normalizeBootstrap(b)).toBe(b);
  });

  it('fills banners.fitbitReconnect (false) in a bootstrap cached before M3, keeping the rest', () => {
    const b = bootstrap({ banners: { verifyEmail: true } as TodayBootstrap['banners'] });
    const out = normalizeBootstrap(b);
    expect(out.banners).toEqual({ verifyEmail: true, fitbitReconnect: false });
    expect(out.week).toBe(b.week);
    expect(normalizeBootstrap(m1Bootstrap()).banners.fitbitReconnect).toBe(false);
    const kept = bootstrap({ banners: { verifyEmail: false, fitbitReconnect: true } });
    expect(normalizeBootstrap(kept)).toBe(kept);
  });
});

describe('normalizeBootstrap (M7)', () => {
  it('fills ready: null in a bootstrap cached before M7, and keeps a given one', () => {
    const old = { ...bootstrap() } as Partial<TodayBootstrap>;
    delete old.ready;
    const out = normalizeBootstrap(old as TodayBootstrap);
    expect(out.ready).toBeNull();
    expect(out.week).toBe(old.week);
    const waiting = bootstrap({ ready: { state: 'waiting' } });
    expect(normalizeBootstrap(waiting)).toBe(waiting);
    const m1 = { ...m1Bootstrap() } as Partial<TodayBootstrap>;
    delete m1.ready;
    expect(normalizeBootstrap(m1 as TodayBootstrap).ready).toBeNull();
  });
});

describe('normalizeBootstrap (M8)', () => {
  it('fills workout: null in a bootstrap cached before M8 (or M1), and keeps a given one', () => {
    for (const make of [bootstrap, m1Bootstrap]) {
      const old = { ...make() } as Partial<TodayBootstrap>;
      delete old.workout;
      expect(normalizeBootstrap(old as TodayBootstrap).workout).toBeNull();
    }
    const now = bootstrap({
      workout: {
        id: vid(),
        kind: 'weights',
        date: DATE,
        startedAt: `${DATE}T18:00:00.000Z`,
        endedAt: null,
        pauses: [],
      },
    });
    expect(normalizeBootstrap(now)).toBe(now);
  });
});

describe('trimCache', () => {
  it('keeps the copies fetched last under a prefix, and leaves other keys alone', async () => {
    const userId = vid();
    const store = await openStore(userId);
    for (const [key, fetchedAt] of [
      ['workout:a', '2026-12-01T00:00:00.000Z'],
      ['workout:b', '2026-12-03T00:00:00.000Z'],
      ['workout:c', '2026-12-02T00:00:00.000Z'],
      ['workouts', '2026-11-01T00:00:00.000Z'],
      ['activity', '2026-11-01T00:00:00.000Z'],
    ]) {
      await store.putCache({ key, data: 1, fetchedAt });
    }
    expect(await store.trimCache('workout:', 2)).toEqual(['workout:a']);
    for (const key of ['workout:b', 'workout:c', 'workouts', 'activity']) {
      expect(await store.getCache(key)).toBeDefined();
    }
    store.close();
    await deleteStores(userId);
  });
});

describe('openStore upgrade from version 1 (M1)', () => {
  it('keeps the queue and the M1 bootstraps (read normalized), and adds the progress store', async () => {
    const userId = vid();
    const ex = exercise();
    const m: Mutation = { type: 'set.delete', mid: vid(), id: vid() };
    const v1 = await makeV1(userId);
    await v1.put('bootstrap', {
      date: DATE,
      data: m1Bootstrap({ exercises: [ex], todaySets: [setDto({ exerciseId: ex.id })] }),
      fetchedAt: 'x',
    });
    await v1.put('queue', { mid: m.mid, seq: 1, mutation: m, attempts: 0 });
    v1.close();

    const store = await openStore(userId);
    const { queue, bootstraps } = await store.load();
    expect(queue.map((q) => q.mid)).toEqual([m.mid]);
    expect(bootstraps).toHaveLength(1);
    expect(bootstraps[0].data).toMatchObject({
      habits: [],
      week: { start: DATE, gymDates: [DATE], streakBefore: 0 },
      profile: { daysPerWeek: 3 },
    });
    await store.putCache({ key: 'progress', data: { x: 1 }, fetchedAt: 'y' });
    expect((await store.getCache('progress'))?.data).toEqual({ x: 1 });
    store.close();
    await deleteStores(userId);
  });

  it('offline right after the update, Today still opens from the M1 cache', async () => {
    const userId = vid();
    const v1 = await makeV1(userId);
    await v1.put('bootstrap', { date: DATE, data: m1Bootstrap(), fetchedAt: 'x' });
    v1.close();
    const e = new OfflineEngine({
      userId,
      store: openStore(userId),
      online: () => false,
      fetch: (() => Promise.reject(new TypeError('offline'))) as typeof fetch,
    });
    await e.ready;
    await e.load(DATE);
    const v = e.view(DATE);
    expect(v.status).toBe('offline');
    expect(v.data?.habits).toEqual([]);
    expect(v.data?.week.start).toBe(DATE);
    await e.close();
    await deleteStores(userId);
  });

  it('an M1 tab still open closes for the upgrade (it has a blocking handler)', async () => {
    const userId = vid();
    const v1 = await makeV1(userId);
    let closed = false;
    v1.addEventListener('versionchange', () => {
      v1.close();
      closed = true;
    });
    const store = await openStore(userId);
    expect(closed).toBe(true);
    store.close();
    await deleteStores(userId);
  });

  it('gives up when an older connection never closes, so the engine works from memory', async () => {
    const userId = vid();
    const v1 = await makeV1(userId); // no versionchange handler: holds on
    await expect(openStore(userId, { blockedMs: 50 })).rejects.toThrow(/blocked/);
    v1.close();
    await deleteStores(userId);
  });
});
