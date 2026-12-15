// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mutation } from '@/modules/sync/schema';
import type { SetDto } from '@/modules/today/types';
import { clearOfflineData } from './clear';
import { DATE, bootstrap, exercise, vid } from './fixtures.test-util';
import { OfflineProvider } from './provider';
import { useToday } from './use-today';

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
