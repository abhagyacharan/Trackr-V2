// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseWorkout } from '@/modules/offline/use-workouts';

let pathname = '/today';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const NOW = Date.parse('2026-12-13T18:09:00Z');
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();

let workout: Partial<UseWorkout>;
const dismissRefused = vi.fn();
vi.mock('@/modules/offline/use-workouts', () => ({ useWorkout: () => workout }));
const toastError = vi.fn();
vi.mock('@/components/ui/sonner', () => ({
  toast: { error: (...a: unknown[]) => toastError(...a) },
}));

import { AppShell, CLOCK_MESSAGE, LOG_HREF, REFUSED_MESSAGE } from './app-shell';

beforeAll(() => {
  // jsdom has no matchMedia; Motion asks it for reduced motion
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
beforeEach(() => {
  pathname = '/today';
  workout = { running: null, title: null, lastSetAt: null, refused: null, dismissRefused };
  dismissRefused.mockReset();
  toastError.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Runs for 38:12, its last set 1:24 ago. */
function running(pauses: { from: string; to: string | null }[] = [], kind = 'weights') {
  workout = {
    ...workout,
    running: {
      id: 'w',
      kind,
      date: '2026-12-13',
      startedAt: ago(2292),
      endedAt: null,
      pauses,
    } as UseWorkout['running'],
    title: 'Push',
    lastSetAt: ago(84),
  };
}
const bar = () => document.querySelector('[data-run-bar]');

function island() {
  return document.querySelector('[data-island]')!;
}

describe('AppShell', () => {
  it('marks the tab of the path as current, in the island and in the panel', () => {
    pathname = '/progress/bench';
    render(<AppShell>page</AppShell>);
    const navs = screen.getAllByRole('navigation', { name: 'Main' });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(within(nav).getByRole('link', { name: 'Progress' })).toHaveProperty(
        'ariaCurrent',
        'page',
      );
      expect(within(nav).getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBe(
        null,
      );
    }
  });

  it('keeps the same island when the page changes, and moves the pill', () => {
    pathname = '/today';
    const { rerender } = render(<AppShell>Today page</AppShell>);
    const before = island();
    const pill = () => island().querySelector('[data-pill]')!.closest('a')!.dataset.tab;
    expect(pill()).toBe('today');

    // what the (tabs) layout does on navigation: same shell, new children, new path
    pathname = '/settings';
    rerender(<AppShell>Settings page</AppShell>);
    expect(island()).toBe(before);
    expect(before.isConnected).toBe(true);
    expect(pill()).toBe('settings');
    expect(island().querySelectorAll('[data-pill]')).toHaveLength(1);
  });

  it('has the + as a link to Log an exercise', () => {
    pathname = '/activity';
    render(<AppShell>x</AppShell>);
    const plus = screen.getByRole('link', { name: 'Log an exercise' });
    expect(plus.getAttribute('href')).toBe(LOG_HREF);
    expect(LOG_HREF).toBe('/today?add=1');
  });

  it('marks no tab outside the four tabs', () => {
    pathname = '/dev/kit/shell';
    render(<AppShell>x</AppShell>);
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(0);
  });
});

describe('the running bar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it('is not there when nothing runs', () => {
    render(<AppShell>x</AppShell>);
    expect(bar()).toBeNull();
    expect(document.querySelector('[data-run-fade]')).toBeNull();
    expect(screen.getByRole('main').className).not.toContain('var(--row)');
  });

  it('leads back to it, ticks once a second, and leaves room under the page', () => {
    running();
    render(<AppShell>x</AppShell>);
    const link = screen.getByRole('link', { name: 'Back to Push, Last set 1:24 ago, 38:12' });
    expect(link.getAttribute('href')).toBe('/activity/now');
    expect(link.textContent).toContain('Last set 1:24 ago');
    expect(screen.getByRole('main').className).toContain('var(--row)');
    // the fade is plain: no blur
    expect(document.querySelector('[data-run-fade]')!.className).not.toContain('blur');
    act(() => vi.advanceTimersByTime(1000));
    expect(link.getAttribute('aria-label')).toBe('Back to Push, Last set 1:25 ago, 38:13');
    expect(link.textContent).toContain('Last set 1:25 ago');
  });

  it('paused: said in words, and the clock waits', () => {
    running([{ from: ago(60), to: null }]);
    render(<AppShell>x</AppShell>);
    const link = screen.getByRole('link', { name: 'Back to Push, Paused, 37:12' });
    expect(link.textContent).toContain('Paused');
    act(() => vi.advanceTimersByTime(5000));
    expect(link.getAttribute('aria-label')).toBe('Back to Push, Paused, 37:12');
  });

  it('another kind has no rest clock', () => {
    running([], 'running');
    render(<AppShell>x</AppShell>);
    expect(bar()!.textContent).toContain('Running');
    expect(bar()!.textContent).not.toContain('Last set');
  });

  it('on /activity/now: no bar, and no tab island on the phone (the panel keeps its tabs)', () => {
    running();
    pathname = '/activity/now';
    render(<AppShell>x</AppShell>);
    expect(bar()).toBeNull();
    expect(document.querySelector('[data-island]')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
  });
});

describe('a refused activity change', () => {
  it.each([
    ['invalid_date', CLOCK_MESSAGE],
    ['not_found', REFUSED_MESSAGE],
  ])('%s is told in a toast, once, then dismissed', (error, message) => {
    workout = { ...workout, refused: { id: 'w', error } as UseWorkout['refused'] };
    render(<AppShell>x</AppShell>);
    expect(toastError).toHaveBeenCalledOnce();
    expect(toastError.mock.calls[0][0]).toBe(message);
    expect(dismissRefused).toHaveBeenCalledOnce();
  });
});
