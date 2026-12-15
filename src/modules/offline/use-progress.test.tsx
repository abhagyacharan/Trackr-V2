// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProgressDto } from '@/modules/progress/types';
import { clearOfflineData } from './clear';
import { DATE, vid } from './fixtures.test-util';
import { getEngine } from './registry';
import { OfflineProvider } from './provider';
import { useLift, useProgress } from './use-progress';

const progress = (gymDays: number): ProgressDto => ({
  profile: { units: 'kg', timeZone: 'Europe/London' },
  streak: {
    weeks: 0,
    target: 3,
    thisWeek: { start: DATE, done: 0, days: Array(7).fill(false), todayIndex: 0 },
    last8: [],
  },
  month: { gymDays, prs: 0 },
  habitsWeek: [],
  lifts: [],
  recentCutoff: '2026-09-15',
});

function setOnLine(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
}

/** A server whose /api/progress answers `reply()`; everything else is a network error. */
function serve(reply: (url: string) => Response | 'network') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const r = url.startsWith('/api/progress') ? reply(url) : 'network';
      if (r === 'network') throw new TypeError('Failed to fetch');
      return r;
    }),
  );
}

function wrapperFor(userId: string) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <OfflineProvider userId={userId}>{children}</OfflineProvider>;
  };
}

describe('useProgress', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await clearOfflineData(undefined, { force: true });
  });

  it('opens offline from the cache, revalidates on `online`, and loses the cache on sign-out', async () => {
    const userId = vid();
    let gymDays = 3;
    serve(() => Response.json({ ok: true, data: progress(gymDays) }));
    setOnLine(true);
    const first = renderHook(() => useProgress(), { wrapper: wrapperFor(userId) });
    await waitFor(() => expect(first.result.current.status).toBe('ready'));
    expect(first.result.current.data?.month.gymDays).toBe(3);
    await getEngine(userId).flushWrites();
    first.unmount();

    // Next visit with no signal: the cached copy at once.
    setOnLine(false);
    serve(() => 'network');
    const second = renderHook(() => useProgress(), { wrapper: wrapperFor(userId) });
    await waitFor(() => expect(second.result.current.status).toBe('offline'));
    expect(second.result.current.data?.month.gymDays).toBe(3);

    // Back online: revalidated.
    gymDays = 4;
    serve(() => Response.json({ ok: true, data: progress(gymDays) }));
    setOnLine(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(second.result.current.status).toBe('ready'));
    expect(second.result.current.data?.month.gymDays).toBe(4);
    second.unmount();

    // Sign-out deletes it: the next offline visit has nothing to show.
    expect(await clearOfflineData(userId)).toMatchObject({ cleared: true });
    setOnLine(false);
    serve(() => 'network');
    const third = renderHook(() => useProgress(), { wrapper: wrapperFor(userId) });
    await waitFor(() => expect(third.result.current.status).toBe('error'));
    expect(third.result.current.data).toBeNull();
    third.unmount();
  });
});

describe('useLift', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await clearOfflineData(undefined, { force: true });
  });

  it('says not_found on a 404', async () => {
    serve(() => Response.json({ ok: false, error: 'not_found' }, { status: 404 }));
    setOnLine(true);
    const id = vid();
    const { result } = renderHook(() => useLift(id, '3m'), { wrapper: wrapperFor(vid()) });
    await waitFor(() => expect(result.current.status).toBe('not_found'));
    expect(result.current).toMatchObject({ data: null, loadingMore: false });
  });
});
