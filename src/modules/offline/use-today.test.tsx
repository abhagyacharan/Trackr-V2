// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import type { ReadyDto } from '@/modules/insights/types';
import type { SetDto } from '@/modules/today/types';
import { clearOfflineData } from './clear';
import { DATE, bootstrap, exercise, vid } from './fixtures.test-util';
import { OfflineProvider } from './provider';
import { useHealthCatchUp, useToday } from './use-today';

describe('useToday', () => {
  afterEach(async () => {
    await clearOfflineData();
    vi.unstubAllGlobals();
  });

  it('loads the date, logs a set at once, and syncs it', async () => {
    const ex = exercise();
    const sent: Mutation[][] = [];
    // A tiny server: keeps the sets it was sent, so the reload after the sync lists them.
    const stored: SetDto[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith('/api/today')) {
          return Response.json({
            ok: true,
            data: bootstrap({ exercises: [ex], todaySets: [...stored] }),
          });
        }
        const { mutations } = JSON.parse(String(init?.body)) as { mutations: Mutation[] };
        sent.push(mutations);
        for (const m of mutations) {
          if (m.type === 'set.upsert') stored.push({ ...m.set, prKind: null, firstLog: true });
        }
        return Response.json({
          ok: true,
          data: { applied: mutations.map((m) => m.mid), rejected: [], sets: [] },
        });
      }),
    );
    const userId = vid();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <OfflineProvider userId={userId}>{children}</OfflineProvider>
    );
    const { result } = renderHook(() => useToday(DATE), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data?.exercises).toHaveLength(1);

    let id = '';
    act(() => {
      id = result.current.logSet({ exerciseId: ex.id, date: DATE, weightG: 60_000, reps: 5 }).id;
    });
    expect(result.current.data?.todaySets.map((s) => s.id)).toEqual([id]);
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(sent).toMatchObject([[{ type: 'set.upsert', set: { id } }]]);
    await waitFor(() => expect(result.current.data?.todaySets[0]?.firstLog).toBe(true));
    expect(result.current.data?.todaySets.map((s) => s.id)).toEqual([id]);
  });

  it('tickHabit shows the tick at once and sends a habit.tick for the date', async () => {
    const habit = { id: vid(), name: 'Water', position: 0, doneToday: false };
    const sent: Mutation[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).startsWith('/api/today')) {
          return Response.json({ ok: true, data: bootstrap({ habits: [habit] }) });
        }
        const { mutations } = JSON.parse(String(init?.body)) as { mutations: Mutation[] };
        sent.push(...mutations);
        return Response.json({
          ok: true,
          data: { applied: mutations.map((m) => m.mid), rejected: [], sets: [] },
        });
      }),
    );
    const userId = vid();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <OfflineProvider userId={userId}>{children}</OfflineProvider>
    );
    const { result } = renderHook(() => useToday(DATE), { wrapper });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.tickHabit(habit.id, true));
    expect(result.current.data?.habits[0].doneToday).toBe(true);
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(sent).toMatchObject([{ type: 'habit.tick', habitId: habit.id, date: DATE, done: true }]);
  });
});

describe('useHealthCatchUp (Ready waiting for last night)', () => {
  afterEach(async () => {
    await clearOfflineData();
    vi.unstubAllGlobals();
  });

  const READY: ReadyDto = { state: 'ready', word: 'normal', metrics: [], basedOn: 20 };

  /** A server whose /api/today answers `first`, then `after` once a sync ran. */
  function serve(first: ReadyDto, after: ReadyDto, syncStatus = 'active') {
    const calls = { today: 0, sync: 0 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith('/api/today')) {
          calls.today += 1;
          return Response.json({
            ok: true,
            data: bootstrap({ ready: calls.sync > 0 ? after : first }),
          });
        }
        if (url === '/api/activity/sync') {
          calls.sync += 1;
          return Response.json({
            ok: true,
            data: { status: syncStatus, lastSyncedAt: null, error: null },
          });
        }
        return Response.json({ ok: true, data: { applied: [], rejected: [], sets: [] } });
      }),
    );
    return calls;
  }

  function mount() {
    const userId = vid();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <OfflineProvider userId={userId}>{children}</OfflineProvider>
    );
    return renderHook(
      () => {
        const t = useToday(DATE);
        useHealthCatchUp(DATE, t);
        return t;
      },
      { wrapper },
    );
  }

  it('waiting: syncs once and loads Today again, which then shows the card', async () => {
    const calls = serve({ state: 'waiting' }, READY);
    const { result } = mount();
    await waitFor(() => expect(result.current.data?.ready?.state).toBe('ready'));
    expect(calls.sync).toBe(1);
    expect(calls.today).toBe(2);
  });

  it('waiting after the sync too: still one sync, no loop', async () => {
    const calls = serve({ state: 'waiting' }, { state: 'waiting' });
    const { result } = mount();
    await waitFor(() => expect(calls.today).toBe(2));
    // give a second round every chance to start
    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.data?.ready?.state).toBe('waiting');
    expect(calls.sync).toBe(1);
    expect(calls.today).toBe(2);
  });

  it('a connection that is not active: no reload after the sync', async () => {
    const calls = serve({ state: 'waiting' }, READY, 'expired');
    mount();
    await waitFor(() => expect(calls.sync).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.today).toBe(1);
  });

  it.each<[string, ReadyDto | null]>([
    ['ready', READY],
    ['history', { state: 'history', nights: 9, need: 14 }],
    ['no card', null],
  ])('%s: no sync', async (_, ready) => {
    const calls = { today: 0, sync: 0 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/activity/sync') calls.sync += 1;
        if (url.startsWith('/api/today')) calls.today += 1;
        return Response.json({ ok: true, data: bootstrap({ ready }) });
      }),
    );
    const { result } = mount();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.sync).toBe(0);
    expect(calls.today).toBe(1);
  });
});
