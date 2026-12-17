// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FadeIn,
  fadeTargets,
  resetSkeletonMarks,
  SkeletonMark,
  SKELETON_WINDOW_MS,
} from './fade-in';

const animate = vi.fn(() => ({ cancel: vi.fn() }));
let reduced = false;

beforeEach(() => {
  resetSkeletonMarks();
  animate.mockClear();
  reduced = false;
  (HTMLElement.prototype as unknown as { animate: typeof animate }).animate = animate;
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('reduce'),
    media: query,
  })) as unknown as typeof window.matchMedia;
  document.documentElement.style.setProperty('--duration-base', '200ms');
  document.documentElement.style.setProperty('--ease-out', 'cubic-bezier(0.23, 1, 0.32, 1)');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
});

function Swap({ ready }: { ready: boolean }) {
  return ready ? (
    <FadeIn>
      <p>data</p>
    </FadeIn>
  ) : (
    <div>
      <SkeletonMark />
      <p>skeleton</p>
    </div>
  );
}

describe('FadeIn', () => {
  it('fades in over a skeleton that was just on screen', () => {
    const { rerender } = render(<Swap ready={false} />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Swap ready />);
    expect(screen.getByText('data')).toBeTruthy();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], {
      duration: 200,
      easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
    });
  });

  it('shows at once when no skeleton was shown', () => {
    render(<Swap ready />);
    expect(animate).not.toHaveBeenCalled();
  });

  it('shows at once when the skeleton left long ago', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const first = render(<Swap ready={false} />);
    first.unmount();
    vi.advanceTimersByTime(SKELETON_WINDOW_MS + 500);
    vi.spyOn(performance, 'now').mockReturnValue(SKELETON_WINDOW_MS + 500);
    render(<Swap ready />);
    expect(animate).not.toHaveBeenCalled();
  });

  it('does not animate with reduced motion (media query)', () => {
    reduced = true;
    const { rerender } = render(<Swap ready={false} />);
    rerender(<Swap ready />);
    expect(animate).not.toHaveBeenCalled();
  });

  it('does not animate when the duration token is zero (reduced motion token)', () => {
    document.documentElement.style.setProperty('--duration-base', '0ms');
    const { rerender } = render(<Swap ready={false} />);
    rerender(<Swap ready />);
    expect(animate).not.toHaveBeenCalled();
  });

  it('keeps the children in the DOM and passes className', () => {
    const { container } = render(
      <FadeIn className="flex">
        <p>x</p>
      </FadeIn>,
    );
    expect(container.firstElementChild?.className).toBe('flex');
  });

  it('never fades the wrapper of a fixed desktop panel: its siblings and the panel fade apart', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<div id="panel" data-shell-panel=""><h1>Push</h1></div>' +
      '<section id="col"><div id="inner"><div id="deep" data-shell-panel=""></div><p id="p"></p></div></section>' +
      '<p id="plain"></p>';
    const ids = fadeTargets(root).map((e) => e.id);
    expect(ids).toEqual(['panel', 'deep', 'p', 'plain']);
    const none = document.createElement('div');
    expect(fadeTargets(none)).toEqual([none]);
  });
});
