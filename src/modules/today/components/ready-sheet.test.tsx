// @vitest-environment jsdom
// 1g Ready to train sheet (spec m7-insights §1; screen 1g states filled, well, nohrv).
import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/responsive-sheet', () => ({
  ResponsiveSheet: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { BELOW, NO_HRV, TODAY, WELL } from './ready-fixtures';
import { ReadySheet } from './ready-sheet';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => cleanup());

const sheet = (ready = BELOW, onOpenChange = () => undefined) =>
  render(<ReadySheet open ready={ready} date={TODAY} onOpenChange={onOpenChange} />);

const row = (key: string) => document.querySelector(`[data-metric="${key}"]`) as HTMLElement;
const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');

describe('ReadySheet', () => {
  it('filled (below): the word, the date and three rows with values, normals and sides', () => {
    sheet();
    expect(screen.getByRole('heading', { name: 'Below your normal' })).toBeTruthy();
    expect(screen.getByText('Ready to train · Sun 13 Dec')).toBeTruthy();
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(3);

    const sleep = row('sleep');
    expect(within(sleep).getByRole('heading', { name: 'Sleep last night' })).toBeTruthy();
    expect(within(sleep).getByText('5 hours 40 minutes')).toBeTruthy();
    expect(text(sleep)).toContain('your normal 7 h 10');
    expect(text(sleep)).toContain('Below your normal');

    expect(within(row('hrv')).getByText('31 milliseconds')).toBeTruthy();
    expect(text(row('hrv'))).toContain('your normal 42 ms');
    expect(text(row('rhr'))).toContain('your normal 57 bpm');
    expect(text(row('rhr'))).toContain('Normal');
  });

  it('each row has a 14-day strip with a text summary, today labelled', () => {
    sheet();
    const strips = screen.getAllByRole('img', { name: /last 14 days/ });
    expect(strips).toHaveLength(3);
    expect(strips[0].getAttribute('aria-label')).toContain('Today 5 hours 40 minutes, below');
    expect(strips[0].querySelectorAll('circle')).toHaveLength(14);
    expect(strips[0].querySelector('[data-band]')).toBeTruthy();
    expect(strips[0].querySelector('[data-normal]')).toBeTruthy();
    expect(within(row('sleep')).getByText('Today')).toBeTruthy();
  });

  it('well rested: sleep and HRV above their normal', () => {
    sheet(WELL);
    expect(screen.getByRole('heading', { name: 'Well rested' })).toBeTruthy();
    expect(text(row('sleep'))).toContain('Above your normal');
    expect(text(row('hrv'))).toContain('Above your normal');
  });

  it('missing HRV: says so, keeps the normal, and draws missing days as stubs', () => {
    sheet(NO_HRV);
    expect(screen.getByRole('heading', { name: 'Normal' })).toBeTruthy();
    const hrv = row('hrv');
    expect(text(hrv)).toContain('Not counted today');
    expect(text(hrv)).toContain('Not recorded last night');
    expect(text(hrv)).toContain('Your normal is 42 ms. Sleep and resting heart rate still count.');
    const strip = within(hrv).getByRole('img');
    expect(strip.querySelectorAll('[data-missing]')).toHaveLength(2);
    expect(strip.getAttribute('aria-label')).toContain('Nothing recorded today');
  });

  it('footnote, Activity link and Close', () => {
    const onOpenChange = vi.fn();
    sheet(BELOW, onOpenChange);
    expect(
      screen.getByText(
        'Based on 30 nights. Your normal is your middle value over the last 30 days.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Sleep and heart in Activity' }).getAttribute('href'),
    ).toBe('/activity');
    screen.getByRole('button', { name: 'Close' }).click();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
