// @vitest-environment jsdom
// 1a Ready to train card (spec m7-insights §1; screens 1a ready-*): every state, and opening and
// closing 1g with the keyboard (the real dialog, as on desktop).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/use-media-query', () => ({ useIsDesktop: () => true }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { BELOW, metric, NO_HRV, TODAY, WELL } from './ready-fixtures';
import { noteReady, ReadyCard, ReadyCardSkeleton, readyExpected } from './ready-card';
import { ReadyTile } from './ready-tile';
import { tileReason } from './ready-text';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => cleanup());

const card = (props: Partial<React.ComponentProps<typeof ReadyCard>> = {}) =>
  render(
    <ReadyCard
      ready={BELOW}
      date={TODAY}
      offline={false}
      fetchedAt={null}
      timeZone="Europe/London"
      {...props}
    />,
  );

const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');

describe('ReadyTile (3a)', () => {
  const tile = (props: Partial<React.ComponentProps<typeof ReadyTile>> = {}) => {
    render(<ReadyTile ready={BELOW} date={TODAY} {...props} />);
    return screen.getByRole('listitem');
  };

  it.each([
    [WELL, 'Ready to train Well rested Slept more, HRV up'],
    [BELOW, 'Ready to train Below normal Slept less, HRV down'],
    [NO_HRV, 'Ready to train Normal No HRV last night'],
  ])('an answer is a button with the word and what moved it (%#)', (ready, name) => {
    tile({ ready });
    const btn = screen.getByRole('button');
    expect([...btn.children].map((c) => text(c)).join(' ')).toBe(name);
    expect(btn.querySelector('[data-level]')!.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([
    [{ state: 'history', nights: 9, need: 14 } as const, false, '9 of 14 nights', 'Learning'],
    [{ state: 'waiting', keys: ['sleep'] as const }, false, 'Waiting', 'Last night isn’t synced'],
    [{ state: 'waiting', keys: ['sleep'] as const }, true, '–', 'Reconnect to see it'],
    [null, false, '–', 'Not synced yet'],
  ])('no answer yet: says why and opens nothing (%#)', (ready, stale, value, why) => {
    const li = tile({ ready: ready as never, stale });
    expect(text(li)).toContain(value);
    expect(text(li)).toContain(why);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('access ended with last night already in: the answer stays, muted', () => {
    tile({ stale: true });
    expect(screen.getByText('Below normal').className).toContain('text-muted');
  });

  it('says what it rests on when nothing moved', () => {
    const at = (key: 'sleep' | 'hrv' | 'rhr', v: number) => metric(key, v, v, 'normal');
    expect(tileReason([at('sleep', 430), at('hrv', 42), at('rhr', 57)])).toBe(
      'All in your usual range',
    );
    expect(tileReason([at('sleep', 430)])).toBe('From your sleep alone');
    expect(tileReason([at('hrv', 42), at('rhr', 57)])).toBe('From your heart alone');
    expect(tileReason([metric('sleep', null, 430, null), at('rhr', 57)])).toBe('No sleep recorded');
    expect(tileReason([metric('sleep', 400, null, null)])).toBe('Learning your normal');
    expect(tileReason([metric('rhr', 64, 57, 'worse')])).toBe('Resting HR up');
  });
});

describe('ReadyCard', () => {
  it('renders nothing without sleep or heart (ready null)', () => {
    const { container } = card({ ready: null });
    expect(container.innerHTML).toBe('');
  });

  it('below: the word, one filled step and the reasons, as a button that opens a dialog', () => {
    const { container } = card();
    const btn = screen.getByRole('button', { name: /Ready to train\s*Below your normal/ });
    expect(btn.getAttribute('aria-haspopup')).toBe('dialog');
    expect(text(btn)).toContain('Slept 5 h 40 (your normal 7 h 10) · HRV 31 ms (normal 42)');
    expect(container.querySelector('[data-level]')!.getAttribute('data-level')).toBe('1');
    expect(container.querySelectorAll('[data-on]')).toHaveLength(1);
  });

  it('well rested: three steps', () => {
    const { container } = card({ ready: WELL });
    expect(screen.getByRole('button', { name: /Well rested/ })).toBeTruthy();
    expect(container.querySelectorAll('[data-level] [data-on]')).toHaveLength(3);
  });

  it('normal: two steps, and says HRV was not recorded', () => {
    const { container } = card({ ready: NO_HRV });
    const btn = screen.getByRole('button', { name: /Normal/ });
    expect(text(btn)).toContain('resting HR 57 bpm (normal 57) · no HRV last night');
    expect(container.querySelectorAll('[data-level] [data-on]')).toHaveLength(2);
  });

  it('not enough history: the count in words and as plates, not a button', () => {
    const { container } = card({ ready: { state: 'history', nights: 9, need: 14 } });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Starts after 14 nights (9 so far)')).toBeTruthy();
    expect(screen.getByRole('img', { name: '9 of 14 nights' })).toBeTruthy();
    expect(container.querySelectorAll('[role=img] i[data-on]')).toHaveLength(9);
  });

  it('waiting for last night: says so, not a button', () => {
    card({ ready: { state: 'waiting' } });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText("Waiting for last night's sleep")).toBeTruthy();
    expect(
      screen.getByText('Not synced yet. Trackr checks again when you open Today.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Fitbit app/)).toBeNull();
  });

  it('waiting with only the heart grant: waits for the heart readings', () => {
    card({ ready: { state: 'waiting', keys: ['hrv', 'rhr'] } });
    expect(screen.getByText("Waiting for last night's heart readings")).toBeTruthy();
  });

  it('one metric (sleep grant only): the word and its one reason', () => {
    card({ ready: { ...BELOW, metrics: [BELOW.metrics[0]] } });
    const btn = screen.getByRole('button', { name: /Below your normal/ });
    expect(text(btn)).toContain('Slept 5 h 40 (your normal 7 h 10)');
    expect(text(btn)).not.toContain('HRV');
    fireEvent.click(btn);
    const dialog = screen.getByRole('dialog', { name: 'Ready to train' });
    expect(dialog.querySelectorAll('[data-metric]')).toHaveLength(1);
  });

  it('two metrics (heart grant only): no sleep row in 1g', () => {
    card({ ready: { ...BELOW, metrics: BELOW.metrics.slice(1) } });
    const btn = screen.getByRole('button', { name: /Below your normal/ });
    expect(text(btn)).toContain('HRV 31 ms (your normal 42)');
    fireEvent.click(btn);
    const dialog = screen.getByRole('dialog', { name: 'Ready to train' });
    expect(
      [...dialog.querySelectorAll('[data-metric]')].map((e) => e.getAttribute('data-metric')),
    ).toEqual(['hrv', 'rhr']);
  });

  it('offline: "as of" the time it was fetched, in the profile time zone', () => {
    card({ offline: true, fetchedAt: '2026-12-13T07:40:00.000Z', timeZone: 'Europe/Berlin' });
    expect(screen.getByRole('button', { name: /as of 08:40/ })).toBeTruthy();
  });

  it('online: no "as of"', () => {
    card({ fetchedAt: '2026-12-13T07:40:00.000Z' });
    expect(screen.queryByText(/as of/)).toBeNull();
  });

  it('opens 1g from the keyboard and closes with Escape and with Close', () => {
    card();
    const btn = screen.getByRole('button', { name: /Below your normal/ });
    // a native button: Tab reaches it, Enter and Space press it
    expect(btn.tagName).toBe('BUTTON');
    btn.focus();
    expect(document.activeElement).toBe(btn);
    fireEvent.click(btn);
    const dialog = screen.getByRole('dialog', { name: 'Ready to train' });
    expect(dialog).toBeTruthy();
    act(() => {
      fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(btn);
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('ReadyCardSkeleton and readyExpected', () => {
  it('is hidden from screen readers', () => {
    const { container } = render(<ReadyCardSkeleton />);
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
  });

  it('remembers whether the last Today had a card', () => {
    noteReady(true);
    expect(readyExpected()).toBe(true);
    noteReady(false);
    expect(readyExpected()).toBe(false);
  });
});
