// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseActivity } from '@/modules/offline/use-activity';
import type { ActivityDayDto, ActivityDto, GoogleConnectionDto } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let search = new URLSearchParams();
const router = { refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useSearchParams: () => search, useRouter: () => router }));

let hook: UseActivity;
const sync = vi.fn<() => Promise<void>>();
const retry = vi.fn();
vi.mock('@/modules/offline/use-activity', () => ({ useActivity: () => hook }));

import { ActivityView } from './activity-view';
import { CONNECT_ERRORS, type ConnectError } from './connect-card';

const NOW = new Date(2026, 11, 13, 19, 0); // Sunday 13 Dec 2026, 19:00 on this device
const TODAY = '2026-12-13';
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  search = new URLSearchParams();
  sync.mockReset();
  sync.mockResolvedValue(undefined);
  retry.mockReset();
});
afterEach(() => cleanup());

/** 30 dates ending today, oldest first. */
function dates(): string[] {
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11, 13 - 29 + i));
    return d.toISOString().slice(0, 10);
  });
}

function days(fill = true): ActivityDayDto[] {
  return dates().map((date, i) => ({
    date,
    steps: fill ? 5000 + i * 100 : null,
    activeMinutes: fill ? 30 + (i % 10) : null,
    caloriesKcal: fill ? 2000 + i : null,
    distanceM: fill ? 4000 + i * 70 : null,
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
    gym: date === '2026-12-10' || date === TODAY,
    lifts:
      date === '2026-12-10'
        ? ['Deadlift', 'Front squat']
        : date === TODAY
          ? ['Push-ups', 'Incline dumbbell press']
          : [],
  }));
}

function data(
  conn: Partial<GoogleConnectionDto> = {},
  over: Partial<ActivityDto> = {},
): ActivityDto {
  return {
    connection: {
      status: 'active',
      googleEmail: null,
      lastSyncedAt: minutesAgo(40),
      accessEndsAt: null,
      lastError: null,
      syncedDays: { count: 30, first: '2026-11-14', last: TODAY },
      grants: { sleep: false, heart: false },
      ...conn,
    },
    units: 'kg',
    today: TODAY,
    // The expectations below are written on this machine's clock.
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    days: days(),
    avg7: {
      steps: 7521,
      activeMinutes: 38,
      caloriesKcal: 2290,
      distanceM: 5300,
      sleepMin: null,
      restingHr: null,
      hrvMs: null,
    },
    grants: { sleep: false, heart: false },
    accessContact: 'access@trackr.example',
    enabled: true,
    ...over,
  };
}

function show(d: ActivityDto | null, over: Partial<UseActivity> = {}) {
  hook = { data: d, status: d ? 'ready' : 'loading', sync, syncing: false, retry, ...over };
  return render(<ActivityView />);
}

describe('ActivityView states', () => {
  it('loading: static shapes, no sync yet', () => {
    show(null);
    expect(screen.getByRole('status', { name: 'Loading activity' })).toBeTruthy();
    expect(sync).not.toHaveBeenCalled();
  });

  it('could not load with nothing saved: an error card whose Try again reads again', () => {
    show(null, { status: 'error' });
    expect(screen.getByText("Couldn't load Activity")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('not set up on this server: says so, offers no Connect, never syncs', () => {
    show(data({ status: 'none' }, { enabled: false }));
    expect(screen.getByText("Activity isn't set up on this server")).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Connect Fitbit/ })).toBeNull();
    expect(sync).not.toHaveBeenCalled();
  });

  it('not connected: what is read and never read, Connect to Google, invite-only line', () => {
    show(data({ status: 'none', lastSyncedAt: null }, { days: days(false) }));
    expect(screen.getByText('Steps, active minutes, calories, distance')).toBeTruthy();
    expect(
      screen.getByText('Never sleep, heart rate, location, weight or anything else'),
    ).toBeTruthy();
    const connect = screen.getByRole('link', { name: 'Connect Fitbit' });
    expect(connect.getAttribute('href')).toBe('/api/google/connect');
    expect(connect.getAttribute('data-variant')).toBe('act');
    expect(screen.getByText(/Invite-only while in testing/)).toBeTruthy();
    const request = screen.getByRole('link', { name: 'Request access' });
    expect(request.getAttribute('href')).toBe(
      'mailto:access@trackr.example?subject=Trackr%20Fitbit%20access',
    );
    expect(screen.getByText(/access@trackr\.example/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Manage Fitbit/ })).toBeNull();
    expect(sync).not.toHaveBeenCalled();
  });

  it('not connected without an access contact: the invite-only line is left out', () => {
    show(data({ status: 'none' }, { accessContact: null }));
    expect(screen.queryByText(/Invite-only/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Request access' })).toBeNull();
  });

  it.each(Object.keys(CONNECT_ERRORS) as ConnectError[])(
    'back from Google with ?error=%s: says what happened, Try again',
    (code) => {
      search = new URLSearchParams({ error: code });
      show(data({ status: 'none', lastSyncedAt: null }));
      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain(CONNECT_ERRORS[code].title);
      expect(alert.textContent).toContain(CONNECT_ERRORS[code].detail);
      expect(screen.getByRole('link', { name: 'Try again' }).getAttribute('href')).toBe(
        '/api/google/connect',
      );
      expect(screen.getByText(/Invite-only while in testing/)).toBeTruthy();
    },
  );

  it('drops ?error= from the address once shown, and keeps saying it on this visit', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    search = new URLSearchParams({ error: 'denied' });
    const { rerender } = show(data({ status: 'none', lastSyncedAt: null }));
    expect(replace).toHaveBeenCalledWith(null, '', '/activity');
    search = new URLSearchParams();
    rerender(<ActivityView />);
    expect(screen.getByRole('alert').textContent).toContain(CONNECT_ERRORS.denied.title);
    replace.mockRestore();
  });

  it('refreshes the layout (the tab dot) when a sync here changes the status', () => {
    router.refresh.mockClear();
    const { rerender } = show(data({ lastSyncedAt: minutesAgo(5) }));
    expect(router.refresh).not.toHaveBeenCalled();
    hook = { ...hook, data: data({ status: 'expired', lastSyncedAt: minutesAgo(5) }) };
    rerender(<ActivityView />);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('denied copy is the prototype’s', () => {
    expect(CONNECT_ERRORS.denied).toEqual({
      title: 'Not connected',
      detail: "Access wasn't allowed on Google's page. Nothing was read.",
    });
  });

  it('an unknown ?error= is ignored', () => {
    search = new URLSearchParams({ error: 'boom' });
    show(data({ status: 'none' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: 'Connect Fitbit' })).toBeTruthy();
  });

  it('offline and not connected: Connect is disabled', () => {
    show(data({ status: 'none' }), { status: 'offline' });
    const btn = screen.getByRole('button', { name: 'Connect Fitbit' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText('Connecting needs the internet.')).toBeTruthy();
  });

  it('first sync: says it is fetching 30 days over blank shapes, no spinner', () => {
    show(data({ lastSyncedAt: null }, { days: days(false) }), { syncing: true });
    expect(screen.getByText('Fetching your last 30 days')).toBeTruthy();
    expect(screen.getByText('This takes a few seconds the first time.')).toBeTruthy();
    expect(document.querySelector('[data-slot=spinner]')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Today' })).toBeNull();
  });

  it('no Fitbit data after a sync: the empty card, Sync now syncs', () => {
    show(data({ lastSyncedAt: minutesAgo(5) }, { days: days(false) }));
    expect(screen.getByText('Connected, but no Fitbit data yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(sync).toHaveBeenCalledOnce();
  });

  it('first sync that finished with nothing: the empty card, not the fetching banner', async () => {
    show(data({ lastSyncedAt: null }, { days: days(false) }));
    // the on-open sync ran and resolved without a sync time
    await act(async () => {});
    expect(screen.queryByText('Fetching your last 30 days')).toBeNull();
    expect(screen.getByText('Connected, but no Fitbit data yet')).toBeTruthy();
  });

  it('filled: today’s four tiles with 7-day averages, the chart and today’s card', () => {
    show(data());
    const tiles = screen.getByRole('list', { name: 'Today' });
    expect(within(tiles).getByText('Steps: 7,900')).toBeTruthy();
    expect(within(tiles).getByText('Active minutes: 39 min')).toBeTruthy();
    expect(within(tiles).getByText('Calories: 2,029 kcal')).toBeTruthy();
    expect(within(tiles).getByText('Distance: 6.0 km')).toBeTruthy();
    expect(within(tiles).getByText('avg 7,521 · 7 days')).toBeTruthy();
    expect(within(tiles).getByText('avg 5.3 · 7 days')).toBeTruthy();
    expect(screen.getAllByText('Fitbit · synced 18:20').length).toBeGreaterThan(0);
    const card = screen.getByRole('region', { name: 'Chosen day' });
    expect(within(card).getByText('Today so far')).toBeTruthy();
    expect(within(card).getByText('Gym day')).toBeTruthy();
    expect(card.textContent).toContain('Push-ups, Incline dumbbell press');
    expect(screen.getAllByRole('link', { name: 'Manage Fitbit' })[0].getAttribute('href')).toBe(
      '/settings/google',
    );
  });

  it('distance in miles for a profile in lb', () => {
    show(data({}, { units: 'lb' }));
    expect(screen.getByText('Distance: 3.7 mi')).toBeTruthy();
    expect(screen.getByText('avg 3.3 · 7 days')).toBeTruthy();
  });

  it('expired: the reconnect banner and button, the data kept, no sync', () => {
    show(data({ status: 'expired', lastSyncedAt: new Date(2026, 11, 11, 18, 0).toISOString() }));
    expect(screen.getByText('Fitbit needs reconnecting')).toBeTruthy();
    expect(screen.getByText(/Data up to Fri 11 Dec is kept\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reconnect Fitbit' }).getAttribute('href')).toBe(
      '/api/google/connect',
    );
    const tiles = screen.getByRole('list', { name: 'Today' });
    expect(tiles.getAttribute('data-stale')).toBe('true');
    expect(screen.getAllByText('Synced Fri 11 Dec').length).toBeGreaterThan(0);
    expect(sync).not.toHaveBeenCalled();
  });

  it('sync error: says so with the last sync time; Retry syncs', () => {
    show(data({ status: 'error', lastSyncedAt: minutesAgo(30), lastError: 'rate_limited' }));
    expect(screen.getByText("Couldn't sync with Fitbit")).toBeTruthy();
    expect(screen.getByText('Showing data from 18:30.')).toBeTruthy();
    expect(screen.getAllByText('Synced 18:30').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(sync).toHaveBeenCalledOnce();
    expect(screen.getByRole('list', { name: 'Today' })).toBeTruthy();
  });

  it('offline from the cache: the offline bar over the saved numbers', () => {
    show(data(), { status: 'offline' });
    expect(screen.getByText(/showing saved data/)).toBeTruthy();
    expect(screen.getByText('Steps: 7,900')).toBeTruthy();
    expect(sync).not.toHaveBeenCalled();
  });
});

describe('ActivityView chart', () => {
  const group = () => screen.getByRole('group', { name: /per day for/ });

  it('switches metric and range; the chosen day stays while in range', () => {
    show(data());
    expect(group().getAttribute('aria-label')).toMatch(/^Steps per day for 7 days/);
    expect(document.querySelectorAll('[data-bar]')).toHaveLength(7);

    fireEvent.click(screen.getByRole('radio', { name: 'Calories' }));
    expect(group().getAttribute('aria-label')).toMatch(/^Calories per day for 7 days/);
    fireEvent.click(screen.getByRole('radio', { name: 'Active min' }));
    expect(group().getAttribute('aria-label')).toMatch(/^Active minutes per day for 7 days/);

    // choose Thursday, then widen to 30 days: still Thursday
    group().focus();
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    expect(screen.getByRole('region', { name: 'Chosen day' }).textContent).toContain(
      'Thursday 10 December',
    );
    fireEvent.click(screen.getByRole('radio', { name: '30d' }));
    expect(document.querySelectorAll('[data-bar]')).toHaveLength(30);
    expect(group().getAttribute('aria-label')).toMatch(/for 30 days/);
    expect(screen.getByRole('region', { name: 'Chosen day' }).textContent).toContain(
      'Thursday 10 December',
    );

    // a day 30 days back, then back to 7: today again
    fireEvent.keyDown(group(), { key: 'Home' });
    fireEvent.click(screen.getByRole('radio', { name: '7d' }));
    expect(screen.getByText('Today so far')).toBeTruthy();
  });

  it('marks gym days with a square and says so in the card', () => {
    show(data());
    expect(document.querySelectorAll('rect[data-gym]')).toHaveLength(2);
    group().focus();
    fireEvent.keyDown(group(), { key: 'Home' }); // Monday 7 Dec: no gym
    const card = screen.getByRole('region', { name: 'Chosen day' });
    expect(card.textContent).toContain('Monday 7 December');
    expect(card.textContent).toContain('No lifts logged');
    fireEvent.keyDown(group(), { key: 'ArrowRight' });
    fireEvent.keyDown(group(), { key: 'ArrowRight' });
    fireEvent.keyDown(group(), { key: 'ArrowRight' });
    expect(card.textContent).toContain('Gym day · Deadlift, Front squat');
  });
});

describe('ActivityView on-open sync', () => {
  it('syncs when never synced', () => {
    show(data({ lastSyncedAt: null }, { days: days(false) }));
    expect(sync).toHaveBeenCalledOnce();
  });

  it('syncs when the last sync is over an hour old', () => {
    show(data({ lastSyncedAt: minutesAgo(61) }));
    expect(sync).toHaveBeenCalledOnce();
  });

  it('does not sync when the last sync is under an hour old, nor again on re-render', () => {
    const { rerender } = show(data({ lastSyncedAt: minutesAgo(59) }));
    hook = { ...hook, data: data({ lastSyncedAt: minutesAgo(120) }) };
    rerender(<ActivityView />);
    expect(sync).not.toHaveBeenCalled();
  });

  it('waits for data before deciding', () => {
    const { rerender } = show(null);
    expect(sync).not.toHaveBeenCalled();
    hook = { ...hook, data: data({ lastSyncedAt: minutesAgo(90) }), status: 'ready' };
    rerender(<ActivityView />);
    expect(sync).toHaveBeenCalledOnce();
  });

  it('always syncs after ?connected=1, then drops it from the address', () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    search = new URLSearchParams({ connected: '1' });
    show(data({ lastSyncedAt: minutesAgo(1) }));
    expect(sync).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith(null, '', '/activity');
    replace.mockRestore();
  });

  it('?connected=1 over a copy saved before connecting: the first-sync view, not Connect', () => {
    search = new URLSearchParams({ connected: '1' });
    show(data({ status: 'none', lastSyncedAt: null }, { days: days(false) }), { syncing: true });
    expect(screen.getByText('Fetching your last 30 days')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Connect Fitbit' })).toBeNull();
  });

  it('?connected=1 before anything loaded still syncs at once', () => {
    search = new URLSearchParams({ connected: '1' });
    show(null);
    expect(sync).toHaveBeenCalledOnce();
  });
});
