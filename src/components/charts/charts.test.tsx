// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LineChart, type LinePoint } from './line-chart';
import { Sparkline } from './sparkline';

beforeAll(() => {
  // jsdom has no ResizeObserver: the chart keeps its default width
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => cleanup());

const POINTS: LinePoint[] = [
  { date: '2026-11-23', value: 67.5, pr: true, label: '23 Nov', detail: '65 × 3' },
  { date: '2026-11-30', value: 70, pr: false, label: '30 Nov' },
  { date: '2026-12-07', value: 72.9, pr: true, label: '7 Dec', detail: '62.5 × 5' },
];

function renderChart(points = POINTS) {
  return render(
    <div>
      <LineChart
        points={points}
        valueText={(v) => `${v} kg`}
        summary="Best estimated 1RM per day, 3 months"
      />
      <button type="button">elsewhere</button>
    </div>,
  );
}

describe('LineChart', () => {
  it('draws one line, red dots on PR days, and hides the drawing from screen readers', () => {
    const { container } = renderChart();
    const svg = container.querySelector('svg[data-chart]')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('data-points')).toBe('3');
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
    expect(container.querySelectorAll('circle[data-pr]')).toHaveLength(2);
    expect(
      screen.getByRole('group', { name: /Best estimated 1RM per day, 3 months/ }),
    ).toBeTruthy();
  });

  it('reads each day with the arrow keys, and Escape clears', () => {
    const { container } = renderChart();
    const group = screen.getByRole('group');
    group.focus();
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(container.querySelector('[data-tooltip]')).not.toBeNull();
    expect(group.textContent).toContain('7 Dec: 72.9 kg, PR, 62.5 × 5');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(group.textContent).toContain('30 Nov: 70 kg');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(group.textContent).toContain('23 Nov: 67.5 kg, PR, 65 × 3');
    fireEvent.keyDown(group, { key: 'Escape' });
    expect(container.querySelector('[data-tooltip]')).toBeNull();
  });

  it('shows the tooltip on tap and clears it on a tap elsewhere', () => {
    const { container } = renderChart();
    const svg = container.querySelector('svg[data-chart]')!;
    svg.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 358, height: 210, right: 358, bottom: 210 }) as DOMRect;
    fireEvent.pointerDown(svg, { clientX: 350 });
    expect(container.querySelector('[data-tooltip]')!.textContent).toContain('72.9 kg · PR');
    act(() => {
      document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(container.querySelector('[data-tooltip]')).toBeNull();
  });

  it('draws one point without a line', () => {
    const { container } = renderChart([POINTS[1]]);
    expect(container.querySelectorAll('polyline')).toHaveLength(0);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });

  it('labels the axes from tokens (chart text, muted)', () => {
    const { container } = renderChart();
    const texts = [...container.querySelectorAll('text')];
    expect(texts.length).toBeGreaterThanOrEqual(5); // 3 y labels + x labels
    expect(texts.every((t) => t.getAttribute('class')?.includes('text-chart'))).toBe(true);
  });
});

describe('Sparkline', () => {
  it('is decorative and draws the line and the newest dot', () => {
    const { container } = render(<Sparkline values={[64, 65, 67, 73]} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('polyline')).toHaveLength(1);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });

  it('draws only a dot for one value, nothing for none', () => {
    const one = render(<Sparkline values={[5]} />);
    expect(one.container.querySelectorAll('polyline')).toHaveLength(0);
    expect(one.container.querySelectorAll('circle')).toHaveLength(1);
    cleanup();
    const none = render(<Sparkline values={[]} />);
    expect(none.container.querySelectorAll('circle')).toHaveLength(0);
  });
});
