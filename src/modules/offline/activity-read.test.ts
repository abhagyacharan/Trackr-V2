import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { ActivityDto } from '@/modules/activity/types';
import { ACTIVITY_KEY, ActivityRead, normaliseActivity } from './activity-read';
import { OfflineEngine } from './engine';
import { bootstrap, vid } from './fixtures.test-util';
import { deleteStores, openStore } from './store';

type Reply = 'network' | { status: number; body?: unknown };
const ok = (data: unknown): Reply => ({ status: 200, body: { ok: true, data } });

function activity(lastSyncedAt: string | null = null, steps: number | null = null): ActivityDto {
  return {
    connection: {
      status: 'active',
      googleEmail: null,
      lastSyncedAt,
      accessEndsAt: null,
      lastError: null,
      syncedDays: { count: 0, first: null, last: null },
      grants: { sleep: false, heart: false },
    },
    units: 'kg',
    today: '2026-12-14',
    timeZone: 'Europe/London',
    days: [
      {
        date: '2026-12-14',
        steps,
        activeMinutes: null,
        caloriesKcal: null,
        distanceM: null,
        sleepMin: null,
        inBedMin: null,
        deepMin: null,
        lightMin: null,
        remMin: null,
        awakeMin: null,
        sleepStart: null,
        sleepEnd: null,
        restingHr: null,
        hrvMs: null,
        gym: false,
        lifts: [],
      },
    ],
    avg7: {
      steps,
      activeMinutes: null,
      caloriesKcal: null,
      distanceM: null,
      sleepMin: null,
      restingHr: null,
      hrvMs: null,
    },
    grants: { sleep: false, heart: false },
    ready: null,
    accessContact: null,
    enabled: true,
  };
}

function harness(userId = vid()) {
  const state = { online: true };
  const calls: string[] = [];
  const server: { get: () => Reply; post: () => Reply } = {
    get: () => ok(activity()),
    post: () => ok({ status: 'active', lastSyncedAt: null, error: null }),
  };
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    let reply: Reply;
    if (url.startsWith('/api/today')) reply = ok(bootstrap());
    else {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      reply = init?.method === 'POST' ? server.post() : server.get();
    }
    if (reply === 'network') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
  }) as typeof fetch;
  const make = () =>
    new OfflineEngine({
      userId,
      store: openStore(userId),
      fetch: fetchFn,
      online: () => state.online,
      setTimer: () => 0,
      clearTimer: () => {},
    });
  return { userId, state, calls, server, fetchFn, make };
}

const until = (cond: () => boolean) => vi.waitFor(() => expect(cond()).toBe(true));

describe('ActivityRead', () => {
  it('keeps the answer under `activity`; offline later, the cached copy shows with status offline', async () => {
    const h = harness();
    const first = activity('2026-12-14T10:00:00.000Z', 8412);
    h.server.get = () => ok(first);
    const e = h.make();
    const r = new ActivityRead(e, h.fetchFn);
    const stop = r.start();
    await until(() => r.snapshot.status === 'ready');
    expect(r.snapshot.data).toEqual(first);
    expect(h.calls).toEqual(['GET /api/activity']);
    stop();
    await e.flushWrites();
    await e.close();

    h.state.online = false;
    const e2 = h.make();
    expect(await e2.readCache(ACTIVITY_KEY)).toEqual(first);
    const r2 = new ActivityRead(e2, h.fetchFn);
    r2.start();
    await until(() => r2.snapshot.data !== null);
    expect(r2.getView()).toMatchObject({ status: 'offline', data: first, syncing: false });
    await e2.close();
    await deleteStores(h.userId);
  });

  it('a server error keeps the cached copy on screen, with status error', async () => {
    const h = harness();
    const e = h.make();
    e.writeCache(ACTIVITY_KEY, activity('cached'));
    h.server.get = () => ({ status: 500, body: { ok: false } });
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.snapshot.data !== null && r.snapshot.status === 'error');
    expect(r.snapshot.data?.connection.lastSyncedAt).toBe('cached');
    await e.close();
    await deleteStores(h.userId);
  });

  it('a network failure with nothing cached is an error; retry loads it', async () => {
    const h = harness();
    h.server.get = () => 'network';
    const e = h.make();
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.snapshot.status === 'error');
    h.server.get = () => ok(activity());
    await r.retry();
    expect(r.snapshot.status).toBe('ready');
    await e.close();
    await deleteStores(h.userId);
  });

  it('sync() posts, then reads again; syncing meanwhile; a second call shares the run', async () => {
    const h = harness();
    const e = h.make();
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.snapshot.status === 'ready');
    const seen: boolean[] = [];
    r.subscribe(() => seen.push(r.getView().syncing));

    h.server.get = () => ok(activity('2026-12-14T11:00:00.000Z', 900));
    const a = r.sync();
    const b = r.sync();
    expect(a).toBe(b);
    expect(r.getView().syncing).toBe(true);
    // one object per change: React's useSyncExternalStore needs a stable snapshot
    expect(r.getView()).toBe(r.getView());
    await a;
    expect(h.calls).toEqual(['GET /api/activity', 'POST /api/activity/sync', 'GET /api/activity']);
    expect(r.getView()).toMatchObject({ status: 'ready', syncing: false });
    expect(r.snapshot.data?.connection.lastSyncedAt).toBe('2026-12-14T11:00:00.000Z');
    expect(seen[0]).toBe(true);
    expect(seen[seen.length - 1]).toBe(false);
    expect(await e.readCache<ActivityDto>(ACTIVITY_KEY)).toMatchObject({ avg7: { steps: 900 } });
    await e.close();
    await deleteStores(h.userId);
  });

  it('a refused sync (429, 404) still reads the server again', async () => {
    const h = harness();
    const e = h.make();
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.snapshot.status === 'ready');
    h.server.post = () => ({ status: 429, body: { ok: false, error: 'rate_limited' } });
    await r.sync();
    expect(h.calls.slice(-2)).toEqual(['POST /api/activity/sync', 'GET /api/activity']);
    expect(r.snapshot.status).toBe('ready');
    await e.close();
    await deleteStores(h.userId);
  });

  it('offline, sync() does nothing; a network failure mid-sync shows the cached copy as offline', async () => {
    const h = harness();
    const e = h.make();
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.snapshot.status === 'ready');
    const before = h.calls.length;

    h.state.online = false;
    await r.sync();
    expect(h.calls.length).toBe(before);
    expect(r.getView().syncing).toBe(false);

    h.state.online = true;
    h.server.post = () => 'network';
    h.server.get = () => 'network';
    await r.sync();
    expect(r.getView()).toMatchObject({ status: 'offline', syncing: false });
    expect(r.snapshot.data).not.toBeNull();
    await e.close();
    await deleteStores(h.userId);
  });
});

/** What a build before M6 kept: no grants, days and averages without sleep and heart. */
function preM6(): ActivityDto {
  const d = activity('2026-12-14T10:00:00.000Z', 8412);
  const rest: Partial<ActivityDto> = { ...d };
  delete rest.grants;
  delete rest.ready;
  const connection: Partial<ActivityDto['connection']> = { ...d.connection };
  delete connection.grants;
  return {
    ...rest,
    connection,
    days: d.days.map((day) => ({
      date: day.date,
      steps: day.steps,
      activeMinutes: null,
      caloriesKcal: null,
      distanceM: null,
      gym: false,
      lifts: [],
    })),
    avg7: { steps: 8412, activeMinutes: null, caloriesKcal: null, distanceM: null },
  } as unknown as ActivityDto;
}

describe('normaliseActivity', () => {
  it('reads a copy cached before M6 as not granted, every sleep and heart value null', () => {
    const n = normaliseActivity(preM6());
    expect(n.grants).toEqual({ sleep: false, heart: false });
    expect(n.connection.grants).toEqual({ sleep: false, heart: false });
    expect(n.days[0]).toMatchObject({
      steps: 8412,
      sleepMin: null,
      inBedMin: null,
      deepMin: null,
      lightMin: null,
      remMin: null,
      awakeMin: null,
      sleepStart: null,
      sleepEnd: null,
      restingHr: null,
      hrvMs: null,
    });
    expect(n.avg7).toEqual({
      steps: 8412,
      activeMinutes: null,
      caloriesKcal: null,
      distanceM: null,
      sleepMin: null,
      restingHr: null,
      hrvMs: null,
    });
  });

  it('a copy from before Ready to train reads as none, the rest as it was', () => {
    const d = activity('2026-12-14T10:00:00.000Z', 8412);
    const old: Partial<ActivityDto> = { ...d };
    delete old.ready;
    expect(normaliseActivity(old as ActivityDto)).toEqual(d);
  });

  it('leaves a complete copy as it is', () => {
    const d = activity();
    expect(normaliseActivity(d)).toBe(d);
  });

  it('the view of a pre-M6 cached copy is normalised (offline)', async () => {
    const h = harness();
    h.state.online = false;
    const e = h.make();
    e.writeCache(ACTIVITY_KEY, preM6());
    const r = new ActivityRead(e, h.fetchFn);
    r.start();
    await until(() => r.getView().status === 'offline');
    const v = r.getView();
    expect(v.data?.grants).toEqual({ sleep: false, heart: false });
    expect(v.data?.days[0].sleepMin).toBeNull();
    expect(v.data?.avg7.hrvMs).toBeNull();
    expect(r.getView()).toBe(v);
    await e.close();
    await deleteStores(h.userId);
  });
});
