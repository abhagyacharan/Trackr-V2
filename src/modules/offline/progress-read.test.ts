import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type { LiftDto, ProgressDto } from '@/modules/progress/types';
import type { Mutation } from '@/modules/sync/schema';
import { OfflineEngine } from './engine';
import { DATE, bootstrap, exercise, setDto, vid } from './fixtures.test-util';
import { LiftRead, ProgressRead, liftKey, warmLifts } from './progress-read';
import { deleteStores, openStore } from './store';

type Reply = 'network' | { status: number; body?: unknown };
const ok = (data: unknown): Reply => ({ status: 200, body: { ok: true, data } });

function progress(over: Partial<ProgressDto> = {}): ProgressDto {
  return {
    profile: { units: 'kg', timeZone: 'Europe/London' },
    streak: {
      weeks: 0,
      target: 3,
      thisWeek: { start: DATE, done: 0, days: Array(7).fill(false), todayIndex: 0 },
      last8: [],
    },
    month: { gymDays: 0, prs: 0 },
    habitsWeek: [],
    lifts: [],
    recentCutoff: '2026-09-15',
    ...over,
  };
}

function lift(history: string[], nextCursor: string | null, over: Partial<LiftDto> = {}): LiftDto {
  const ex = exercise();
  return {
    insights: { stall: null, sleep: null },
    profile: { units: 'kg' },
    exercise: {
      id: ex.id,
      name: ex.name,
      kind: ex.kind,
      perDumbbell: false,
      muscle: 'chest',
      subgroup: null,
    },
    metric: 'e1rm',
    range: '3m',
    points: [],
    best: null,
    bestByReps: [],
    history: history.map((date) => {
      const s = setDto({ exerciseId: ex.id, date });
      return { date, sets: [s], bestSetId: s.id };
    }),
    nextCursor,
    ...over,
  };
}

function harness(userId = vid()) {
  const state = { online: true };
  const calls: string[] = [];
  const server: { route: (url: string) => Reply; sync: (muts: Mutation[]) => Reply } = {
    route: () => ok(progress()),
    sync: (muts: Mutation[]): Reply =>
      ok({ applied: muts.map((m) => m.mid), rejected: [], sets: [] }),
  };
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    let reply: Reply;
    if (url.startsWith('/api/sync')) {
      reply = server.sync((JSON.parse(String(init?.body)) as { mutations: Mutation[] }).mutations);
    } else if (url.startsWith('/api/today')) {
      reply = ok(bootstrap());
    } else {
      calls.push(url);
      reply = server.route(url);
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
  return { userId, state, calls, server, make };
}

/** Wait until the read is no longer loading, or until `cond` holds. */
const until = (cond: () => boolean) => vi.waitFor(() => expect(cond()).toBe(true));

describe('ProgressRead', () => {
  it('fetches and keeps the answer; offline later, the cached copy shows with status offline', async () => {
    const h = harness();
    const first = progress({ month: { gymDays: 4, prs: 2 } });
    h.server.route = () => ok(first);
    const e = h.make();
    const r = new ProgressRead(e);
    const stop = r.start();
    await until(() => r.snapshot.status === 'ready');
    expect(r.snapshot.data).toEqual(first);
    stop();
    await e.flushWrites();
    await e.close();

    // A new page load with no signal.
    h.state.online = false;
    const e2 = h.make();
    const r2 = new ProgressRead(e2);
    r2.start();
    await until(() => r2.snapshot.data !== null);
    expect(r2.snapshot).toMatchObject({ status: 'offline', data: first });
    await e2.close();
    await deleteStores(h.userId);
  });

  it('a network failure with nothing cached is an error; Retry loads it', async () => {
    const h = harness();
    h.server.route = () => 'network';
    const e = h.make();
    const r = new ProgressRead(e);
    r.start();
    await until(() => r.snapshot.status === 'error');
    expect(r.snapshot.data).toBeNull();

    h.server.route = () => ok(progress());
    const p = r.retry();
    expect(r.snapshot.status).toBe('loading');
    await p;
    expect(r.snapshot.status).toBe('ready');
    await e.close();
    await deleteStores(h.userId);
  });

  it('a server error keeps the cached copy on screen, with status error', async () => {
    const h = harness();
    const e = h.make();
    e.writeCache('progress', progress({ recentCutoff: 'cached' }));
    h.server.route = () => ({ status: 500, body: { ok: false } });
    const r = new ProgressRead(e);
    r.start();
    await until(() => r.snapshot.data !== null && r.snapshot.status === 'error');
    expect(r.snapshot.data?.recentCutoff).toBe('cached');
    await e.close();
    await deleteStores(h.userId);
  });

  it('opened again in the same session, it starts from the copy in memory: no loading frame', async () => {
    const h = harness();
    const first = progress({ month: { gymDays: 2, prs: 1 } });
    h.server.route = () => ok(first);
    const e = h.make();
    const r = new ProgressRead(e);
    const stop = r.start();
    await until(() => r.snapshot.status === 'ready');
    stop();

    // Back on 2a after another tab: ready with the data before start() is even called.
    const again = new ProgressRead(e);
    expect(again.snapshot).toMatchObject({ status: 'ready', data: first });
    // …and it still revalidates.
    const fresh = progress({ month: { gymDays: 3, prs: 1 } });
    h.server.route = () => ok(fresh);
    again.start();
    await until(() => again.snapshot.data?.month.gymDays === 3);
    await e.close();
    await deleteStores(h.userId);
  });

  it('a fresh session with nothing in memory still starts as loading', async () => {
    const h = harness();
    const e = h.make();
    expect(new ProgressRead(e).snapshot.status).toBe('loading');
    expect(e.peekCache('progress')).toBeUndefined();
    await e.close();
    await deleteStores(h.userId);
  });

  it('revalidates after a sync batch applied', async () => {
    const h = harness();
    const ex = exercise();
    const e = h.make();
    await e.ready;
    await e.load(DATE);
    h.server.route = () => ok(progress({ month: { gymDays: 0, prs: 0 } }));
    const r = new ProgressRead(e);
    r.start();
    await until(() => r.snapshot.status === 'ready');
    const before = h.calls.length;

    h.server.route = () => ok(progress({ month: { gymDays: 1, prs: 1 } }));
    e.logSet({ exerciseId: ex.id, date: DATE, weightG: 1000, reps: 5 });
    await e.sync();
    await until(() => r.snapshot.data?.month.gymDays === 1);
    expect(h.calls.length).toBe(before + 1);
    expect(await e.readCache<ProgressDto>('progress')).toMatchObject({ month: { gymDays: 1 } });
    await e.close();
    await deleteStores(h.userId);
  });

  it('drops answers that arrive after stop', async () => {
    const h = harness();
    const e = h.make();
    const r = new ProgressRead(e);
    const stop = r.start();
    stop();
    await e.flushWrites();
    await new Promise((res) => setTimeout(res, 20));
    expect(r.snapshot.status).toBe('loading');
    await e.close();
    await deleteStores(h.userId);
  });
});

describe('LiftRead', () => {
  it('asks for the exercise and range, and on 404 says not_found and deletes the cached copy', async () => {
    const h = harness();
    const id = vid();
    const e = h.make();
    e.writeCache(liftKey(id, '1y'), lift([DATE], null));
    await e.flushWrites();
    h.server.route = () => ({ status: 404, body: { ok: false, error: 'not_found' } });
    const r = new LiftRead(e, id, '1y');
    r.start();
    await until(() => r.snapshot.status === 'not_found');
    expect(r.snapshot.data).toBeNull();
    expect(h.calls).toEqual([`/api/progress/${id}?range=1y`]);
    await e.flushWrites();
    await e.close();
    const e2 = h.make();
    expect(await e2.readCache(liftKey(id, '1y'))).toBeUndefined();
    await e2.close();
    await deleteStores(h.userId);
  });

  it('a warmed lift opens at once in the same session (the cached first page)', async () => {
    const h = harness();
    const page = lift(['2026-10-01'], null);
    h.server.route = () => ok(page);
    const e = h.make();
    await warmLifts(e, [page.exercise.id]);
    const r = new LiftRead(e, page.exercise.id, '3m');
    expect(r.snapshot).toMatchObject({ status: 'ready', data: page });
    await e.close();
    await deleteStores(h.userId);
  });

  it('loadMore appends pages in memory; only the first page is cached; revalidation refetches them', async () => {
    const h = harness();
    const id = vid();
    const pages: Record<string, LiftDto> = {
      '': lift(['2026-12-14', '2026-12-10'], '2026-12-10'),
      '2026-12-10': lift(['2026-12-07', '2026-12-03'], '2026-12-03'),
      '2026-12-03': lift(['2026-11-30'], null),
    };
    h.server.route = (url) => ok(pages[new URL(url, 'http://x').searchParams.get('cursor') ?? '']);
    const e = h.make();
    const r = new LiftRead(e, id, '3m');
    r.start();
    await until(() => r.snapshot.status === 'ready');
    const dates = () => r.snapshot.data?.history.map((d) => d.date);

    const more = r.loadMore();
    expect(r.snapshot.loadingMore).toBe(true);
    void r.loadMore(); // a second tap while loading does nothing
    await more;
    expect(r.snapshot.loadingMore).toBe(false);
    expect(dates()).toEqual(['2026-12-14', '2026-12-10', '2026-12-07', '2026-12-03']);
    expect(r.snapshot.data?.nextCursor).toBe('2026-12-03');
    expect(h.calls).toHaveLength(2);
    expect(h.calls[1]).toBe(`/api/progress/${id}?range=3m&cursor=2026-12-10`);

    const cached = await e.readCache<LiftDto>(liftKey(id, '3m'));
    expect(cached?.history.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-10']);

    // An edit on an older day: the revalidation brings both pages back, not just the first.
    pages['2026-12-10'] = lift(['2026-12-08', '2026-12-03'], '2026-12-03');
    await r.revalidate();
    expect(dates()).toEqual(['2026-12-14', '2026-12-10', '2026-12-08', '2026-12-03']);
    expect(h.calls).toHaveLength(4);

    await r.loadMore();
    expect(dates()).toHaveLength(5);
    expect(r.snapshot.data?.nextCursor).toBeNull();
    await r.loadMore(); // nothing more
    expect(h.calls).toHaveLength(5);
    await e.close();
    await deleteStores(h.userId);
  });

  it("keeps the first page's insights when history pages (which carry none) are appended", async () => {
    const h = harness();
    const id = vid();
    const insights: LiftDto['insights'] = {
      stall: null,
      sleep: { state: 'need', have: 5, need: 12 },
    };
    const pages: Record<string, LiftDto> = {
      '': lift(['2026-12-14', '2026-12-10'], '2026-12-10', { insights }),
      '2026-12-10': lift(['2026-12-07'], null), // a history page: insights empty
    };
    h.server.route = (url) => ok(pages[new URL(url, 'http://x').searchParams.get('cursor') ?? '']);
    const e = h.make();
    const r = new LiftRead(e, id, '3m');
    r.start();
    await until(() => r.snapshot.status === 'ready');
    await r.loadMore();
    expect(r.snapshot.data?.history).toHaveLength(3);
    expect(r.snapshot.data?.insights).toEqual(insights);
    // a revalidation that brings both pages back again keeps them too
    await r.revalidate();
    expect(r.snapshot.data?.history).toHaveLength(3);
    expect(r.snapshot.data?.insights).toEqual(insights);
    await e.close();
    await deleteStores(h.userId);
  });

  it('loadMore failing for network keeps the list and can be tried again', async () => {
    const h = harness();
    const first = lift([DATE], '2026-12-10');
    h.server.route = () => ok(first);
    const e = h.make();
    const r = new LiftRead(e, vid(), 'all');
    r.start();
    await until(() => r.snapshot.status === 'ready');
    h.server.route = () => 'network';
    await r.loadMore();
    expect(r.snapshot).toMatchObject({ status: 'ready', loadingMore: false, data: first });
    await e.close();
    await deleteStores(h.userId);
  });
});

describe('warmLifts', () => {
  it('caches each lift’s 3M first page, skips fresh copies, deletes on 404, and refetches after a sync', async () => {
    const h = harness();
    const [a, b, gone] = [vid(), vid(), vid()];
    h.server.route = (url) =>
      url.includes(gone)
        ? { status: 404, body: { ok: false, error: 'not_found' } }
        : ok(lift([DATE], '2026-12-10'));
    // A stale copy from an earlier visit.
    const store = await openStore(h.userId);
    await store.putCache({
      key: liftKey(gone, '3m'),
      data: lift([DATE], null),
      fetchedAt: '2026-01-01T00:00:00.000Z',
    });
    store.close();
    const e = h.make();
    await warmLifts(e, [a, b, gone]);
    expect(h.calls).toEqual([
      `/api/progress/${a}?range=3m`,
      `/api/progress/${b}?range=3m`,
      `/api/progress/${gone}?range=3m`,
    ]);
    expect((await e.readCache<LiftDto>(liftKey(a, '3m')))?.history).toHaveLength(1);
    expect(await e.readCache(liftKey(gone, '3m'))).toBeUndefined();

    // Fresh: not fetched again.
    await warmLifts(e, [a, b]);
    expect(h.calls).toHaveLength(3);

    // A batch applied since: stale, fetched again.
    await e.load(DATE);
    e.logSet({ exerciseId: exercise().id, date: DATE, weightG: 1000, reps: 5 });
    await e.sync();
    await new Promise((r) => setTimeout(r, 2));
    await warmLifts(e, [a]);
    expect(h.calls).toHaveLength(4);
    await e.close();
    await deleteStores(h.userId);
  });

  it('does nothing offline and stops at the first network failure', async () => {
    const h = harness();
    const e = h.make();
    h.state.online = false;
    await warmLifts(e, [vid()]);
    expect(h.calls).toEqual([]);
    h.state.online = true;
    h.server.route = () => 'network';
    await warmLifts(e, [vid(), vid()]);
    expect(h.calls).toHaveLength(1);
    await e.close();
    await deleteStores(h.userId);
  });

  it('a warmed lift opens offline from the cache', async () => {
    const h = harness();
    const id = vid();
    h.server.route = () => ok(lift(['2026-12-14', '2026-12-10'], null));
    const e = h.make();
    await warmLifts(e, [id]);
    await e.flushWrites();
    await e.close();
    h.state.online = false;
    const e2 = h.make();
    const r = new LiftRead(e2, id, '3m');
    r.start();
    await until(() => r.snapshot.data !== null);
    expect(r.snapshot.status).toBe('offline');
    expect(r.snapshot.data?.history).toHaveLength(2);
    await e2.close();
    await deleteStores(h.userId);
  });
});

describe('M7 cached copies and fetchedAt', () => {
  it('old cached progress and lift copies normalise (stalledSince null, insights empty)', async () => {
    const h = harness();
    const id = vid();
    const oldLift = lift([DATE], null) as Partial<LiftDto>;
    delete oldLift.insights;
    const oldProgress = progress({
      lifts: [{ id, name: 'Bench' } as unknown as ProgressDto['lifts'][number]],
    });
    const store = await openStore(h.userId);
    await store.putCache({
      key: liftKey(id, '3m'),
      data: oldLift,
      fetchedAt: '2026-12-01T07:40:00.000Z',
    });
    await store.putCache({
      key: 'progress',
      data: oldProgress,
      fetchedAt: '2026-12-01T07:41:00.000Z',
    });
    store.close();
    h.state.online = false;
    const e = h.make();
    const l = new LiftRead(e, id, '3m');
    l.start();
    await until(() => l.snapshot.data !== null);
    expect(l.snapshot.data?.insights).toEqual({ stall: null, sleep: null });
    expect(l.snapshot.fetchedAt).toBe('2026-12-01T07:40:00.000Z');
    const p = new ProgressRead(e);
    p.start();
    await until(() => p.snapshot.data !== null);
    expect(p.snapshot.data?.lifts[0]!.stalledSince).toBeNull();
    expect(p.snapshot.fetchedAt).toBe('2026-12-01T07:41:00.000Z');
    await e.close();
    await deleteStores(h.userId);
  });

  it('fetchedAt is null while loading and the fetch time of the new copy once fetched', async () => {
    const h = harness();
    h.server.route = () => ok(progress());
    const e = h.make();
    const r = new ProgressRead(e);
    expect(r.snapshot.fetchedAt).toBeNull();
    const stop = r.start();
    await until(() => r.snapshot.status === 'ready');
    const rec = await e.readCacheRecord('progress');
    expect(r.snapshot.fetchedAt).toBe(rec?.fetchedAt);
    expect(r.snapshot.fetchedAt).not.toBeNull();
    stop();
    await e.close();
    await deleteStores(h.userId);
  });
});
