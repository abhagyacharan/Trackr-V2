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
      screen.getByText("Sleep, resting heart rate, HRV (you can untick these on Google's page)"),
    ).toBeTruthy();
    expect(
      screen.getByText('Never heart rate through the day, location, weight or anything else'),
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
    avg7: { ...base.avg7, sleepMin: 418, restingHr: 59, hrvMs: 40 },
  };
}

const section = () => screen.getByRole('region', { name: 'Sleep and heart' });
const chips = () =>
  within(screen.getByRole('radiogroup', { name: 'Metric' }))
    .getAllByRole('radio')
    .map((r) => r.textContent);

describe('ActivityView sleep and heart', () => {
  it('both granted: sleep last night, resting heart rate and HRV with 7-day averages', () => {
    show(health());
    const list = within(section()).getByRole('list', { name: 'Sleep and heart' });
    // durations read as hours and minutes, the times in the profile's zone
    expect(
      within(list).getByText('Sleep last night: 7 hours 12 minutes, 23:18 to 06:52'),
    ).toBeTruthy();
    expect(list.textContent).toContain('23:18 → 06:52');
    // the stage bar is decoration; the four stages are named in text
    const bar = list.querySelector('[data-stages]')!;
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(bar.children).toHaveLength(4);
    for (const s of ['Deep', 'REM', 'Light', 'Awake'])
      expect(within(list).getByText(s)).toBeTruthy();
    expect(within(list).getByText('1 hour 24 minutes')).toBeTruthy();
    expect(within(list).getByText('3 hours 50 minutes')).toBeTruthy();
    expect(within(list).getByText('20 minutes')).toBeTruthy();
    // the average: shown "6 h 58 m", read "6 hours 58 minutes"
    expect(within(list).getByText('6 h 58 m')).toBeTruthy();
    expect(within(list).getByText('6 hours 58 minutes')).toBeTruthy();
    expect(within(list).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    expect(within(list).getByText('HRV: 42 ms')).toBeTruthy();
    expect(within(list).getByText('avg 59 · 7 days')).toBeTruthy();
    expect(within(list).getByText('avg 40 · 7 days')).toBeTruthy();
    expect(within(section()).queryByText('Add sleep and heart rate')).toBeNull();
    expect(chips()).toEqual(['Steps', 'Active min', 'Calories', 'Sleep', 'Resting HR', 'HRV']);
  });

  it('neither granted (a connection from before M6): the Add card, three chips, no Night line', () => {
    show(data());
    expect(within(section()).getByText('Add sleep and heart rate')).toBeTruthy();
    const allow = within(section()).getByRole('link', { name: 'Allow on Google' });
    expect(allow.getAttribute('href')).toBe('/api/google/connect');
    expect(allow.getAttribute('data-variant')).toBe('act');
    expect(within(section()).getByText('Never heart rate through the day')).toBeTruthy();
    expect(within(section()).queryByRole('list', { name: 'Sleep and heart' })).toBeNull();
    expect(chips()).toEqual(['Steps', 'Active min', 'Calories']);
    const card = screen.getByRole('region', { name: 'Chosen day' });
    expect(card.querySelector('[data-night]')).toBeNull();
    expect(card.textContent).not.toContain('Night');
  });

  it('sleep not allowed: its Allow tile, the heart tiles still show; no Sleep chip', () => {
    show(health({ sleep: false, heart: true }));
    const list = within(section()).getByRole('list', { name: 'Sleep and heart' });
    expect(within(list).getByText('Sleep')).toBeTruthy();
    expect(within(list).getByText("Not allowed on Google's page.")).toBeTruthy();
    expect(
      within(list).getByRole('link', { name: 'Allow sleep on Google' }).getAttribute('href'),
    ).toBe('/api/google/connect');
    expect(within(list).queryByText(/Sleep last night/)).toBeNull();
    expect(within(list).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    expect(chips()).toEqual(['Steps', 'Active min', 'Calories', 'Resting HR', 'HRV']);
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).not.toContain('asleep');
    expect(night.textContent).not.toContain('→');
    expect(night.textContent).toContain('58bpm resting');
    expect(night.textContent).toContain('42ms HRV');
  });

  it('heart not allowed: its Allow tile, sleep still shows; no heart chips', () => {
    show(health({ sleep: true, heart: false }));
    const list = within(section()).getByRole('list', { name: 'Sleep and heart' });
    expect(within(list).getByText('Resting heart rate and HRV')).toBeTruthy();
    expect(
      within(list).getByRole('link', { name: 'Allow resting heart rate and HRV on Google' }),
    ).toBeTruthy();
    expect(within(list).queryByText(/^Resting heart rate:/)).toBeNull();
    expect(within(list).getByText(/^Sleep last night: 7 hours 12 minutes/)).toBeTruthy();
    expect(chips()).toEqual(['Steps', 'Active min', 'Calories', 'Sleep']);
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).toContain('asleep');
    expect(night.textContent).not.toContain('bpm');
    expect(night.textContent).not.toContain('HRV');
  });

  it('no night recorded today: says so even when the night before has one; heart still shows', () => {
    show(health(undefined, { todayNight: false }));
    const list = within(section()).getByRole('list', { name: 'Sleep and heart' });
    expect(within(list).getByText('No night recorded')).toBeTruthy();
    expect(within(list).getByText('Wear your Fitbit to bed to see sleep here.')).toBeTruthy();
    expect(within(list).queryByText(/^Sleep last night:/)).toBeNull();
    expect(within(list).getByText('Resting heart rate: 58 bpm')).toBeTruthy();
    const night = screen.getByRole('region', { name: 'Chosen day' }).querySelector('[data-night]')!;
    expect(night.textContent).toContain('No night recorded');
  });

  it('offline: Allow is disabled', () => {
    show(health({ sleep: false, heart: true }), { status: 'offline' });
    const btn = within(section()).getByRole('button', { name: 'Allow sleep on Google' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    show(data(), { status: 'offline' });
    const add = within(section()).getByRole('button', { name: 'Allow on Google' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Allowing needs the internet.')).toBeTruthy();
  });

  it('expired: the sleep and heart numbers show muted (stale)', () => {
    show(health(undefined, undefined, { status: 'expired' }));
    const list = within(section()).getByRole('list', { name: 'Sleep and heart' });
    expect(list.getAttribute('data-stale')).toBe('true');
    expect(within(list).getByText(/^Sleep last night:/)).toBeTruthy();
  });

  it('sync error: the section still shows under the alert', () => {
    show(health(undefined, undefined, { status: 'error', lastError: 'rate_limited' }));
    expect(screen.getByText("Couldn't sync with Fitbit")).toBeTruthy();
    expect(within(section()).getByText('HRV: 42 ms')).toBeTruthy();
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
    expect(section()).toBeTruthy();
  });
});

describe('ActivityView chart: sleep and heart', () => {
  const group = () => screen.getByRole('group', { name: /per (day|night) for/ });

  it('the chips are radios in their own wrapping group; the range switch sits after them', () => {
    show(health());
    const metric = screen.getByRole('radiogroup', { name: 'Metric' });
    // a box of its own (display: contents would drop its role and label in some browsers)
    expect(metric.className).not.toMatch(/\bcontents\b/);
    expect(metric.className).toMatch(/\bflex-wrap\b/);
    // the range is not inside the chips' group
    expect(within(metric).queryByRole('radio', { name: '7d' })).toBeNull();
    const radios = within(metric).getAllByRole('radio');
    expect(radios).toHaveLength(6);
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios.slice(1).every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
    const range = screen.getByRole('radiogroup', { name: 'Range' });
    expect(
      within(range)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['7d', '30d']);
    // the range sits at the end of the chips' last line, in the room a hidden spacer keeps
    expect(metric.parentElement).toBe(range.parentElement);
    expect(range.className).toMatch(/\babsolute\b/);
    const room = metric.querySelector('[data-slot="range-room"]');
    expect(room?.getAttribute('aria-hidden')).toBe('true');
    expect(room).toBe(metric.lastElementChild);
    expect(metric.compareDocumentPosition(range) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Sleep: in hours, the average "avg 6 h 58", read as hours and minutes', () => {
    show(health());
    fireEvent.click(screen.getByRole('radio', { name: 'Sleep' }));
    expect(screen.getByRole('radio', { name: 'Sleep' }).getAttribute('aria-checked')).toBe('true');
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
    fireEvent.click(screen.getByRole('radio', { name: 'Resting HR' }));
    expect(group().getAttribute('aria-label')).toMatch(
      /^Resting heart rate per day for 7 days, 7-day average 59 bpm\./,
    );
    expect(screen.getByText('avg 59')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'HRV' }));
    expect(group().getAttribute('aria-label')).toMatch(
      /^HRV per day for 7 days, 7-day average 40 ms\./,
    );
  });

  it('a metric whose grant goes away falls back to Steps', () => {
    const { rerender } = show(health());
    fireEvent.click(screen.getByRole('radio', { name: 'HRV' }));
    hook = { ...hook, data: health({ sleep: true, heart: false }) };
    rerender(<ActivityView />);
    expect(group().getAttribute('aria-label')).toMatch(/^Steps per day/);
    expect(screen.queryByRole('radio', { name: 'HRV' })).toBeNull();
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
