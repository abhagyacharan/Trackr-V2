// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseActivity } from '@/modules/offline/use-activity';
import type { UseWorkout, UseWorkouts } from '@/modules/offline/use-workouts';
import type { WorkoutRow } from '@/modules/workouts/types';
import { BELOW } from '@/modules/today/components/ready-fixtures';
import type { ActivityDayDto, ActivityDto, GoogleConnectionDto } from '../types';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let search = new URLSearchParams();
const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useSearchParams: () => search, useRouter: () => router }));

let hook: UseActivity;
const sync = vi.fn<() => Promise<void>>();
const retry = vi.fn();
vi.mock('@/modules/offline/use-activity', () => ({ useActivity: () => hook }));

let workout: Partial<UseWorkout>;
let list: UseWorkouts;
const start = vi.fn<(kind: string) => Promise<unknown>>();
vi.mock('@/modules/offline/use-workouts', () => ({
  useWorkout: () => workout,
  useWorkouts: () => list,
}));
vi.mock('@/modules/offline/use-today', () => ({ useToday: () => ({ data: null }) }));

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
  start.mockReset();
  start.mockResolvedValue({});
  router.push.mockReset();
  workout = { running: null, status: 'ready', start: start as unknown as UseWorkout['start'] };
  list = {
    items: [],
    status: 'ready',
    hasMore: false,
    loadingMore: false,
    loadMore: vi.fn(),
    retry: vi.fn(),
  };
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
    ready: null,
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
      screen.getByText("Sleep, resting heart rate, HRV (you can untick these on Google's page)"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Heart rate only while you time an activity; never location, weight or anything else',
      ),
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

    pick('Calories');
    expect(group().getAttribute('aria-label')).toMatch(/^Calories per day for 7 days/);
    pick('Active minutes');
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

// M6: sleep and heart (screen 3a sleepTile, heartTiles, askTile, addCard, the chips, the night).

/** A local time on the given day of Dec 2026, as an ISO instant (the test's time zone is local). */
const at = (day: number, h: number, m: number) => new Date(2026, 11, day, h, m).toISOString();

/** Days with nights: today 7 h 12 (23:18 → 06:52), Thursday 5 h 52 (00:12 → 06:04). */
function healthDays(over: { todayNight?: boolean } = {}): ActivityDayDto[] {
  return days().map((d) => {
    const dom = Number(d.date.slice(8));
    const isToday = d.date === TODAY;
    const isThu = d.date === '2026-12-10';
    if (isToday && over.todayNight === false) return { ...d, restingHr: 58, hrvMs: 42 };
    const sleepMin = isToday ? 432 : isThu ? 352 : 400;
    return {
      ...d,
      sleepMin,
      inBedMin: sleepMin + 20,
      deepMin: isToday ? 84 : 60,
      remMin: isToday ? 98 : 80,
      lightMin: isToday ? 230 : sleepMin - 140,
      awakeMin: 20,
      sleepStart: isToday ? at(12, 23, 18) : isThu ? at(10, 0, 12) : at(dom - 1, 23, 0),
      sleepEnd: isToday ? at(13, 6, 52) : isThu ? at(10, 6, 4) : at(dom, 6, 0),
      restingHr: isToday ? 58 : isThu ? 62 : 60,
      hrvMs: isToday ? 42 : isThu ? 35 : 40,
    };
  });
}

function health(
  grants: { sleep: boolean; heart: boolean } = { sleep: true, heart: true },
  over: { todayNight?: boolean } = {},
  conn: Partial<GoogleConnectionDto> = {},
): ActivityDto {
  const base = data({ grants, ...conn });
  return {
    ...base,
    grants,
    days: healthDays(over),
    ready: grants.heart ? BELOW : null,
    avg7: { ...base.avg7, sleepMin: 418, restingHr: 59, hrvMs: 40 },
  };
}

const tileList = () => screen.getByRole('list', { name: 'Today' });
const sleepRow = () => screen.getByRole('list', { name: 'Sleep' });
const menuButton = () => screen.getByRole('button', { name: /^Metric: / });
/** Opens the metric menu by keyboard. */
function openMenu() {
  fireEvent.keyDown(menuButton(), { key: 'Enter' });
  return screen.getByRole('menu');
}
function pick(name: string) {
  openMenu();
  fireEvent.click(screen.getByRole('menuitemradio', { name }));
}
function metrics() {
  const names = within(openMenu())
    .getAllByRole('menuitemradio')
    .map((r) => r.textContent);
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  return names;
}

describe('ActivityView sleep and heart', () => {
  it('both granted: six tiles in one grid, sleep on a row of its own, 7-day averages', () => {
    show(health());
    expect(
      [...tileList().querySelectorAll('[data-tile]')].map((t) => t.getAttribute('data-tile')),
    ).toEqual(['steps', 'activeMinutes', 'caloriesKcal', 'distanceM', 'restingHr', 'ready']);
    expect(screen.queryByRole('heading', { name: 'Sleep and heart' })).toBeNull();
    const row = sleepRow();
    // durations read as hours and minutes, the times in the profile's zone
    expect(
      within(row).getByText('Sleep last night: 7 hours 12 minutes, 23:18 to 06:52'),
    ).toBeTruthy();
    expect(row.textContent).toContain('23:18 → 06:52');
    // the stage bar is decoration; the four stages are named in text
    const bar = row.querySelector('[data-stages]')!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.children).toHaveLength(4);
    for (const s of ['Deep', 'REM', 'Light', 'Awake'])
      expect(within(row).getByText(s)).toBeTruthy();
    expect(within(row).getByText('1 hour 24 minutes')).toBeTruthy();
    expect(within(row).getByText('3 hours 50 minutes')).toBeTruthy();
    expect(within(row).getByText('20 minutes')).toBeTruthy();
    // the average: shown "6 h 58 m", read "6 hours 58 minutes"
    expect(within(row).getByText('6 h 58 m')).toBeTruthy();
    expect(within(row).getByText('6 hours 58 minutes')).toBeTruthy();
    expect(within(tileList()).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    expect(within(tileList()).queryByText(/HRV: /)).toBeNull();
    expect(within(tileList()).getByText('avg 59 · 7 days')).toBeTruthy();
    expect(screen.queryByText('Add sleep and heart rate')).toBeNull();
    expect(metrics()).toEqual([
      'Steps',
      'Active minutes',
      'Calories',
      'Sleep',
      'Resting heart rate',
      'HRV',
    ]);
  });

  it('missing values: a dash in each of the six tiles, no averages', () => {
    const d = health();
    const none = {
      steps: null,
      activeMinutes: null,
      caloriesKcal: null,
      distanceM: null,
      restingHr: null,
      hrvMs: null,
    };
    show({
      ...d,
      days: d.days.map((x) => (x.date === TODAY ? { ...x, ...none } : x)),
      ready: null,
      avg7: { ...d.avg7, ...none },
    });
    const list = tileList();
    expect(within(list).getAllByText(/: no data yet$/)).toHaveLength(5);
    expect(within(list).getAllByText('–')).toHaveLength(6);
    expect(within(list).getAllByText('No 7-day average yet')).toHaveLength(5);
  });

  it('neither granted (a connection from before M6): the Add card, four tiles, no Night line', () => {
    show(data());
    expect(screen.getByRole('heading', { name: 'Add sleep and heart rate' })).toBeTruthy();
    const allow = screen.getByRole('link', { name: 'Allow on Google' });
    expect(allow.getAttribute('href')).toBe('/api/google/connect');
    expect(allow.getAttribute('data-variant')).toBe('act');
    expect(screen.getByText('Heart rate only while you time an activity')).toBeTruthy();
    expect(tileList().querySelectorAll('[data-tile]')).toHaveLength(4);
    expect(screen.queryByRole('list', { name: 'Sleep' })).toBeNull();
    expect(metrics()).toEqual(['Steps', 'Active minutes', 'Calories']);
    const card = screen.getByRole('region', { name: 'Chosen day' });
    expect(card.querySelector('[data-night]')).toBeNull();
    expect(card.textContent).not.toContain('Night');
  });

  it('sleep not allowed: its Allow tile, the heart tiles still show; no Sleep in the menu', () => {
    show(health({ sleep: false, heart: true }));
    const row = sleepRow();
    expect(within(row).getByText('Sleep')).toBeTruthy();
    expect(within(row).getByText("Not allowed on Google's page.")).toBeTruthy();
    expect(
      within(row).getByRole('link', { name: 'Allow sleep on Google' }).getAttribute('href'),
    ).toBe('/api/google/connect');
    expect(within(row).queryByText(/Sleep last night/)).toBeNull();
    expect(within(tileList()).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    expect(metrics()).toEqual(['Steps', 'Active minutes', 'Calories', 'Resting heart rate', 'HRV']);
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).not.toContain('asleep');
    expect(night.textContent).not.toContain('→');
    expect(night.textContent).toContain('58bpm resting');
    expect(night.textContent).toContain('42ms HRV');
  });

  it('heart not allowed: Ready to train on a row of its own, its Allow card, sleep still shows', () => {
    show(health({ sleep: true, heart: false }));
    const row = sleepRow();
    expect(within(row).getByText('Resting heart rate and HRV')).toBeTruthy();
    expect(
      within(row).getByRole('link', { name: 'Allow resting heart rate and HRV on Google' }),
    ).toBeTruthy();
    expect(tileList().querySelectorAll('[data-tile]')).toHaveLength(5);
    expect(tileList().querySelector('[data-tile=restingHr]')).toBeNull();
    expect(tileList().querySelector('[data-tile=ready]')!.className).toContain('col-span-2');
    expect(within(row).getByText(/^Sleep last night: 7 hours 12 minutes/)).toBeTruthy();
    expect(metrics()).toEqual(['Steps', 'Active minutes', 'Calories', 'Sleep']);
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).toContain('asleep');
    expect(night.textContent).not.toContain('bpm');
    expect(night.textContent).not.toContain('HRV');
  });

  it('no night recorded today: says so even when the night before has one; heart still shows', () => {
    show(health(undefined, { todayNight: false }));
    const row = sleepRow();
    expect(within(row).getByText('No night recorded')).toBeTruthy();
    expect(within(row).getByText('Wear your Fitbit to bed to see sleep here.')).toBeTruthy();
    expect(within(row).queryByText(/^Sleep last night:/)).toBeNull();
    expect(within(tileList()).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).toContain('No night recorded');
  });

  it('Ready to train opens its details, without a link back to this page', async () => {
    show(health());
    const tile = within(tileList()).getByRole('button', {
      name: /^Ready to train\s*Below normal\s*Slept less, HRV down$/,
    });
    fireEvent.click(tile);
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('HRV')).toBeTruthy();
    expect(within(sheet).queryByRole('link')).toBeNull();
  });

  it('offline: Allow is disabled', () => {
    show(health({ sleep: false, heart: true }), { status: 'offline' });
    const btn = within(sleepRow()).getByRole('button', { name: 'Allow sleep on Google' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    show(data(), { status: 'offline' });
    const add = screen.getByRole('button', { name: 'Allow on Google' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Allowing needs the internet.')).toBeTruthy();
  });

  it('expired: the sleep and heart numbers show muted (stale)', () => {
    show(health(undefined, undefined, { status: 'expired' }));
    expect(sleepRow().getAttribute('data-stale')).toBe('true');
    expect(tileList().getAttribute('data-stale')).toBe('true');
    expect(within(sleepRow()).getByText(/^Sleep last night:/)).toBeTruthy();
  });

  it('sync error: the tiles and the sleep row still show under the alert', () => {
    show(health(undefined, undefined, { status: 'error', lastError: 'rate_limited' }));
    expect(screen.getByText("Couldn't sync with Fitbit")).toBeTruthy();
    expect(within(tileList()).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    expect(sleepRow()).toBeTruthy();
  });

  it('loading and first sync: the skeleton has the sleep and heart shapes', () => {
    show(null);
    expect(document.querySelector('[data-sk=sleep-heart]')).toBeTruthy();
    cleanup();
    show(data({ lastSyncedAt: null }, { days: days(false) }), { syncing: true });
    expect(document.querySelector('[data-sk=sleep-heart]')).toBeTruthy();
  });

  it('a day with only sleep and heart data is not the "no Fitbit data" card', () => {
    const d = health();
    show({
      ...d,
      days: d.days.map((x) => ({
        ...x,
        steps: null,
        activeMinutes: null,
        caloriesKcal: null,
        distanceM: null,
      })),
    });
    expect(screen.queryByText('Connected, but no Fitbit data yet')).toBeNull();
    expect(sleepRow()).toBeTruthy();
  });
});

describe('ActivityView chart: sleep and heart', () => {
  const group = () => screen.getByRole('group', { name: /per (day|night) for/ });

  it('the metric menu: opens and moves by keyboard, ticks the chosen one, returns focus', async () => {
    show(health());
    const button = menuButton();
    expect(button.getAttribute('aria-label')).toBe('Metric: Steps');
    button.focus();
    const menu = openMenu();
    expect(document.querySelector('[data-slot=dropdown-menu-scrim]')).toBeTruthy();
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items).toHaveLength(6);
    expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
      'false',
    ]);
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1], { key: 'Enter' });
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(menuButton().getAttribute('aria-label')).toBe('Metric: Active minutes');
    expect(document.activeElement).toBe(menuButton());

    openMenu();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(menuButton());
  });

  it('a tap outside closes the menu', async () => {
    show(health());
    openMenu();
    await act(() => new Promise((r) => setTimeout(r, 0)));
    fireEvent.pointerDown(document.querySelector('[data-slot=dropdown-menu-scrim]')!, {
      button: 0,
      pointerType: 'mouse',
    });
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(
      within(screen.getByRole('radiogroup', { name: 'Range' }))
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['7d', '30d']);
  });

  it('Sleep: in hours, the average "avg 6 h 58", read as hours and minutes', () => {
    show(health());
    pick('Sleep');
    expect(menuButton().getAttribute('aria-label')).toBe('Metric: Sleep');
    expect(group().getAttribute('aria-label')).toMatch(
      /^Time asleep per night for 7 days, 7-day average 6 hours 58 minutes asleep\./,
    );
    expect(screen.getByText('avg 6 h 58')).toBeTruthy();
    expect(document.querySelectorAll('[data-bar]')).toHaveLength(7);
    fireEvent.click(screen.getByRole('radio', { name: '30d' }));
    expect(document.querySelectorAll('[data-bar]')).toHaveLength(30);
    expect(group().getAttribute('aria-label')).toMatch(/^Time asleep per night for 30 days/);
  });

  it('Resting HR in bpm, HRV in ms', () => {
    show(health());
    pick('Resting heart rate');
    expect(group().getAttribute('aria-label')).toMatch(
      /^Resting heart rate per day for 7 days, 7-day average 59 bpm\./,
    );
    expect(screen.getByText('avg 59')).toBeTruthy();
    pick('HRV');
    expect(group().getAttribute('aria-label')).toMatch(
      /^HRV per day for 7 days, 7-day average 40 ms\./,
    );
  });

  it('a metric whose grant goes away falls back to Steps', () => {
    const { rerender } = show(health());
    pick('HRV');
    hook = { ...hook, data: health({ sleep: true, heart: false }) };
    rerender(<ActivityView />);
    expect(group().getAttribute('aria-label')).toMatch(/^Steps per day/);
    expect(metrics()).not.toContain('HRV');
  });

  it('the day card has the Night line: bed → wake, woke today / Thursday, asleep, bpm, ms', () => {
    show(health());
    const card = screen.getByRole('region', { name: 'Chosen day' });
    const night = card.querySelector('[data-night]')!;
    expect(night.textContent).toContain('Night · 23:18 → 06:52, woke today');
    expect(within(card).getByText('7 h 12').getAttribute('aria-hidden')).toBe('true');
    expect(within(card).getByText(/7 hours 12 minutes/)).toBeTruthy();
    expect(night.textContent).toContain('58bpm resting');
    expect(night.textContent).toContain('42ms HRV');
    group().focus();
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    fireEvent.keyDown(group(), { key: 'ArrowLeft' });
    expect(card.textContent).toContain('Thursday 10 December');
    expect(card.querySelector('[data-night]')!.textContent).toContain(
      'Night · 00:12 → 06:04, woke Thursday',
    );
    expect(within(card).getByText('5 h 52')).toBeTruthy();
    expect(card.querySelector('[data-night]')!.textContent).toContain('62bpm resting');
  });
});

// M8: Start activity and the last three activities (screen 3a M8).

const row = (i: number, over: Partial<WorkoutRow> = {}): WorkoutRow => ({
  id: `w${i}`,
  kind: 'weights',
  date: `2026-12-${String(13 - i).padStart(2, '0')}`,
  startedAt: new Date(2026, 11, 13 - i, 17, 31).toISOString(),
  endedAt: new Date(2026, 11, 13 - i, 18, 35).toISOString(),
  pauses: [],
  title: 'Push',
  activeMs: 64 * 60_000,
  sets: 19,
  totalG: 3_605_000,
  prs: 1,
  avgBpm: null,
  ...over,
});
const startButtons = () => screen.queryAllByRole('button', { name: 'Start activity' });
const dialogOpen = () => screen.queryByRole('radiogroup', { name: 'Activity' });

describe('ActivityView start and recent activities', () => {
  it('has Start (phone and panel) that opens the sheet, also with no Fitbit', async () => {
    show(data({ status: 'none', lastSyncedAt: null }));
    expect(startButtons().length).toBeGreaterThan(0);
    expect(dialogOpen()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Activities' })).toBeTruthy();
    expect(screen.getByText('None yet')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Show all' })).toBeNull();
    fireEvent.click(startButtons()[0]);
    await act(async () => {});
    expect(dialogOpen()).toBeTruthy();
  });

  it('while one runs there is no Start: the bar is the way to it', () => {
    workout = { ...workout, running: { id: 'r' } as UseWorkout['running'] };
    show(data());
    expect(startButtons()).toHaveLength(0);
  });

  it('waits to know whether one runs', () => {
    workout = { ...workout, status: 'loading' };
    show(data());
    expect(startButtons().every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('shows the last three and Show all', () => {
    list = { ...list, items: [0, 1, 2, 3].map((i) => row(i)) };
    show(data());
    const shown = screen.getByRole('list', { name: 'Last activities' });
    expect(within(shown).getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Show all' }).getAttribute('href')).toBe(
      '/activity/history',
    );
  });

  it('first sync: Start, but no activities under the fetching banner', () => {
    show(data({ lastSyncedAt: null }, { days: days(false) }), { syncing: true });
    expect(startButtons().length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: 'Activities' })).toBeNull();
  });

  it('Activity could not load: Start and the saved activities still show', () => {
    list = { ...list, items: [row(0)] };
    show(null, { status: 'error' });
    expect(startButtons().length).toBeGreaterThan(0);
    expect(screen.getByRole('list', { name: 'Last activities' })).toBeTruthy();
  });
});
