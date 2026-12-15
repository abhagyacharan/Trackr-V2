// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

let pathname = '/today';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { AppShell, LOG_HREF } from './app-shell';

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
afterEach(() => cleanup());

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
