// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { HEART_PAD, HeartChart, heartRuns, heartScale, nearest } from './heart-chart';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const MIN = 60_000;
/** Ten minutes, one value per 15 s. */
const SERIES = Array.from({ length: 41 }, (_, i) => 100 + i);
const MARKS = [
  { id: 'a', at: 2 * MIN, pr: false },
  { id: 'b', at: 5 * MIN, pr: true },
  { id: 'c', at: 9 * MIN, pr: false },
];

function chart(over: Partial<React.ComponentProps<typeof HeartChart>> = {}) {
  const onSelect = vi.fn();
  const view = render(
    <HeartChart
      series={SERIES}
      stepS={15}
      durationMs={10 * MIN}
      from="17:31"
      to="17:41"
      marks={MARKS}
      selected={1}
      onSelect={onSelect}
      summary="Heart rate."
      {...over}
    />,
  );
  const svg = view.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 326, height: 202 }) as DOMRect;
  return { ...view, svg, onSelect };
}
/** Where the plot puts a minute, at the 326 px default width. */
const px = (min: number) => HEART_PAD.left + (min * (326 - HEART_PAD.left - HEART_PAD.right)) / 10;

describe('the arithmetic', () => {
  it('puts the y labels on tens around the readings', () => {
    expect(heartScale([92, null, 148])).toEqual({ lo: 80, hi: 150, ticks: [80, 120, 150] });
    expect(heartScale([100]).hi).toBeGreaterThan(heartScale([100]).lo);
  });
  it('splits the line where there is no reading', () => {
    expect(heartRuns([1, 2, null, 3, null, null, 4, 5])).toEqual([[0, 1], [3], [6, 7]]);
    expect(heartRuns([null, null])).toEqual([]);
  });
  it('finds the nearest set', () => {
    expect(nearest(0, [10, 50, 90])).toBe(0);
    expect(nearest(69, [10, 50, 90])).toBe(1);
    expect(nearest(500, [10, 50, 90])).toBe(2);
  });
});

describe('HeartChart', () => {
  it('draws one line, broken at gaps, a lone reading as a dot', () => {
    const series: (number | null)[] = [...SERIES];
    series[10] = null;
    series[12] = null;
    const { container } = chart({ series });
    const runs = [...container.querySelectorAll('path[data-run]')];
    expect(runs.map((r) => r.getAttribute('data-run'))).toEqual(['10', '1', '28']);
    expect(runs[1].getAttribute('d')).toContain('h0.01');
    expect(runs.every((r) => r.getAttribute('class') === 'stroke-act')).toBe(true);
  });

  it('marks the PR in words and the chosen set by size and crosshair', () => {
    const { container } = chart();
    const labels = [...container.querySelectorAll('[data-pr]')];
    expect(labels.map((l) => l.textContent)).toEqual(['PR']);
    expect(Number(labels[0].getAttribute('x'))).toBeCloseTo(px(5));
    expect(container.querySelector('[data-selected]')!.getAttribute('data-set')).toBe('b');
    expect(Number(container.querySelector('[data-crosshair]')!.getAttribute('x1'))).toBeCloseTo(
      px(5),
    );
    expect(container.querySelector('[data-reading]')).toBeTruthy();
  });

  it('no dot on the line when the chosen set has no reading', () => {
    const series: (number | null)[] = [...SERIES];
    series[20] = null;
    expect(chart({ series }).container.querySelector('[data-reading]')).toBeNull();
  });

  it('a press anywhere picks the nearest set', () => {
    const { svg, onSelect } = chart();
    fireEvent.pointerDown(svg, { clientX: px(2) + 40, clientY: 5 });
    fireEvent.pointerDown(svg, { clientX: 325, clientY: 190 });
    expect(onSelect.mock.calls).toEqual([[0], [2]]);
  });

  it('the arrow keys go through the sets and stop at the ends', () => {
    const { getByRole, onSelect, rerender } = chart();
    const group = getByRole('group');
    expect(group.tabIndex).toBe(0);
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'a']) {
      fireEvent.keyDown(group, { key });
    }
    expect(onSelect.mock.calls).toEqual([[0], [2], [0], [2]]);
    rerender(
      <HeartChart
        series={SERIES}
        stepS={15}
        durationMs={10 * MIN}
        from=""
        to=""
        marks={MARKS}
        selected={2}
        onSelect={onSelect}
        summary=""
      />,
    );
    fireEvent.keyDown(getByRole('group'), { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenLastCalledWith(2);
  });

  it('without sets it is a picture, not a control', () => {
    const { getByRole, queryByRole } = chart({ marks: [], selected: null });
    expect(getByRole('img', { name: 'Heart rate.' })).toBeTruthy();
    expect(queryByRole('group')).toBeNull();
  });
});
