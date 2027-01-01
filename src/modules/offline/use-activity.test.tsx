// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityDto } from '@/modules/activity/types';
import { clearOfflineData } from './clear';
import { vid } from './fixtures.test-util';
import { OfflineProvider } from './provider';
import { getEngine } from './registry';
import { useActivity } from './use-activity';

const activity = (steps: number | null): ActivityDto => ({
  connection: {
    status: 'active',
    googleEmail: null,
    lastSyncedAt: '2026-12-14T10:00:00.000Z',
    accessEndsAt: null,
    lastError: null,
    syncedDays: { count: 1, first: '2026-12-14', last: '2026-12-14' },
    grants: { sleep: false, heart: false },
  },
  units: 'kg',
  today: '2026-12-14',
  timeZone: 'Europe/London',
  days: [],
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
});

function setOnLine(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

/** /api/activity answers `get()`, the sync POST `post()`; everything else is a network error. */
function serve(get: () => Response | 'network', post: () => Response | 'network' = get) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      let r: Response | 'network' = 'network';
      if (url === '/api/activity/sync' && method === 'POST') r = post();
      else if (url === '/api/activity') r = get();
      if (url.startsWith('/api/activity')) calls.push(`${method} ${url}`);
      if (r === 'network') throw new TypeError('Failed to fetch');
      return r;
    }),
  );
  return calls;
}

function wrapperFor(userId: string) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <OfflineProvider userId={userId}>{children}</OfflineProvider>;
  };
}

describe('useActivity', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await clearOfflineData(undefined, { force: true });
  });

  it('opens offline from the cache, and sync() posts then reads again', async () => {
    const userId = vid();
    let steps = 8412;
    serve(() => Response.json({ ok: true, data: activity(steps) }));
    setOnLine(true);
    const first = renderHook(() => useActivity(), { wrapper: wrapperFor(userId) });
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    expect(first.result.current.data?.avg7.steps).toBe(8412);
    await getEngine(userId).flushWrites();
    first.unmount();

    // Next visit with no signal: the cached copy at once; sync does nothing.
    setOnLine(false);
    const offlineCalls = serve(() => 'network');
    const second = renderHook(() => useActivity(), { wrapper: wrapperFor(userId) });
    await waitFor(() => expect(second.result.current.status).toBe('offline'));
    expect(second.result.current.data?.avg7.steps).toBe(8412);
    await act(() => second.result.current.sync());
    expect(offlineCalls.filter((c) => c.startsWith('POST'))).toEqual([]);

    // Online again: sync() posts, then the screen shows the server's answer.
    steps = 9000;
    setOnLine(true);
    const calls = serve(
      () => Response.json({ ok: true, data: activity(steps) }),
      () =>
        Response.json({ ok: true, data: { status: 'active', lastSyncedAt: null, error: null } }),
    );
    let run: Promise<void> = Promise.resolve();
    act(() => {
      run = second.result.current.sync();
    });
    expect(second.result.current.syncing).toBe(true);
    await act(() => run);
    expect(second.result.current.syncing).toBe(false);
    expect(second.result.current.status).toBe('ready');
    expect(second.result.current.data?.avg7.steps).toBe(9000);
    expect(calls).toContain('POST /api/activity/sync');
    second.unmount();
  });
});
