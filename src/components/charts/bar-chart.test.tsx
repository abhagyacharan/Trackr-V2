// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BAR_PAD, BarChart, barLayout, slotAt, type Bar } from './bar-chart';

beforeAll(() => {
  // jsdom has no ResizeObserver: the chart keeps its default width
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => cleanup());

const BARS: Bar[] = [
  { key: '2026-12-07', value: 9210, gym: true, label: 'M' },
  { key: '2026-12-08', value: 6120, gym: false, label: 'T' },
  { key: '2026-12-09', value: null, gym: false, label: 'W' },
  { key: '2026-12-10', value: 11204, gym: true, label: 'T' },
  { key: '2026-12-11', value: 0, gym: false, label: 'F' },
];

function Harness({ start = 4 }: { start?: number | null }) {
  const [sel, setSel] = React.useState<number | null>(start);
  return (
    <>
      <BarChart
        bars={BARS}
        selected={sel}
        onSelect={setSel}
        avg={7521}
        avgLabel="avg 7,521"
        summary="Steps per day for 5 days."
        describe={(i) => `bar ${BARS[i].key}`}
      />
      <output data-testid="sel">{String(sel)}</output>
    </>
  );
}

describe('barLayout', () => {
  it('leaves a gap of at least 2 px, puts the tallest under the top padding, and skips missing days', () => {
    const { slot, base, bars, y } = barLayout([100, null, 50, 0], 400, 200, 80);
    expect(slot).toBe((400 - BAR_PAD.left - BAR_PAD.right) / 4);
    expect(base).toBe(200 - BAR_PAD.bottom);
    expect(bars[1]).toBeNull();
    const [a, , c, d] = bars as NonNullable<(typeof bars)[number]>[];
    expect(slot - a.w).toBeGreaterThanOrEqual(2);
    expect(a.top).toBeGreaterThan(BAR_PAD.top); // 8 % headroom
    expect(c.top).toBeGreaterThan(a.top);
    // 0 is a stub as tall as the rounding, not nothing
    expect(base - d.top).toBe(d.r);
    expect(y(80)).toBeGreaterThan(a.top);
  });

  it('copes with no values at all', () => {
    const { bars } = barLayout([null, null], 300);
    expect(bars).toEqual([null, null]);
  });

  it('finds the slot under a point, clamped to the ends', () => {
    expect(slotAt(-10, 5, 50)).toBe(0);
    expect(slotAt(BAR_PAD.left + 125, 5, 50)).toBe(2);
    expect(slotAt(9999, 5, 50)).toBe(4);
  });
});

describe('BarChart', () => {
  it('draws a bar per day with data, an ink square per gym day, and the average', () => {
    const { container } = render(<Harness />);
    const svg = container.querySelector('svg[data-chart]')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('path')).toHaveLength(4); // the null day has none
    expect(container.querySelectorAll('rect[data-gym]')).toHaveLength(2);
    expect(container.querySelector('[data-avg]')!.textContent).toBe('avg 7,521');
    expect(screen.getByRole('group', { name: /Steps per day for 5 days/ })).toBeTruthy();
  });

  it('dims the other bars and inks the chosen label', () => {
    const { container } = render(<Harness start={3} />);
    const chosen = container.querySelector('[data-selected] path')!;
    expect(chosen.getAttribute('class')).toContain('fill-act');
    expect(chosen.getAttribute('class')).not.toContain('opacity-55');
    const other = container.querySelector('[data-bar="2026-12-07"] path')!;
    expect(other.getAttribute('class')).toContain('opacity-55');
    expect(container.querySelector('[data-selected] text')!.getAttribute('class')).toContain(
      'fill-ink',
    );
  });

  it('chooses days with the arrow keys, Home and End, and says the day', () => {
    render(<Harness start={4} />);
    const group = screen.getByRole('group');
    group.focus();
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(screen.getByTestId('sel').textContent).toBe('3');
    expect(group.textContent).toContain('bar 2026-12-10');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(screen.getByTestId('sel').textContent).toBe('0');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(screen.getByTestId('sel').textContent).toBe('0');
    fireEvent.keyDown(group, { key: 'End' });
    expect(screen.getByTestId('sel').textContent).toBe('4');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByTestId('sel').textContent).toBe('4');
  });

  it('chooses the bar under a tap', () => {
    const { container } = render(<Harness start={null} />);
    const svg = container.querySelector('svg[data-chart]')!;
    svg.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 334, height: 200, right: 334, bottom: 200 }) as DOMRect;
    fireEvent.pointerDown(svg, { clientX: 10 });
    expect(screen.getByTestId('sel').textContent).toBe('0');
    fireEvent.pointerDown(svg, { clientX: 330 });
    expect(screen.getByTestId('sel').textContent).toBe('4');
  });

  it('keeps the same bar elements when the values change (redraws in place)', () => {
    const { container, rerender } = render(
      <BarChart bars={BARS} selected={0} onSelect={() => {}} summary="s" describe={() => ''} />,
    );
    const before = container.querySelector('[data-bar="2026-12-07"] path');
    rerender(
      <BarChart
        bars={BARS.map((b) => ({ ...b, value: b.value == null ? null : b.value / 2 }))}
        selected={0}
        onSelect={() => {}}
        summary="s"
        describe={() => ''}
      />,
    );
    expect(container.querySelector('[data-bar="2026-12-07"] path')).toBe(before);
    expect(container.querySelector('[data-avg]')).toBeNull();
  });

  it('uses only chart tokens for its text', () => {
    const { container } = render(<Harness />);
    const texts = [...container.querySelectorAll('text')];
    expect(texts.length).toBe(6); // 5 day labels + the average
    expect(texts.every((t) => t.getAttribute('class')?.includes('text-chart'))).toBe(true);
  });
});
