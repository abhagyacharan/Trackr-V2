'use client';

import * as React from 'react';

/**
 * Data fades in over its skeleton (DESIGN.md "Motion": base duration, ease-out, nothing waits
 * behind an entrance animation).
 *
 * How it knows a skeleton was on screen: every skeleton renders <SkeletonMark/>, which counts
 * itself in a module-level tally and stamps the time it left. <FadeIn> looks at that tally in a
 * layout effect when it mounts. A skeleton → content swap is one React commit, so the mark has
 * just unmounted (or is still mounting out) when FadeIn mounts: that is the only case that
 * fades. Content that renders at once (a cached tab, a full page load, data already there) finds
 * no recent skeleton and shows at once. The fade is a Web Animation started before the first
 * paint (no flash of full opacity), with the duration and easing read from the design tokens;
 * reduced motion zeroes the token, so nothing runs. A desktop panel inside is faded on its own
 * (see `fadeTargets`). Only opacity moves, so nothing shifts, and
 * the content is never hidden from assistive tech (no aria-hidden, no display change).
 */

/** A skeleton counts as "just before" if it left this recently (ms). One commit is ~0. */
export const SKELETON_WINDOW_MS = 250;

let marksMounted = 0;
let lastGoneAt = Number.NEGATIVE_INFINITY;

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** Render once inside each skeleton (loading.tsx or a client skeleton). Renders nothing. */
export function SkeletonMark() {
  React.useLayoutEffect(() => {
    marksMounted += 1;
    return () => {
      marksMounted -= 1;
      lastGoneAt = now();
    };
  }, []);
  return null;
}

/** True when a skeleton is on screen or left a moment ago. */
export function skeletonWasShown(): boolean {
  return marksMounted > 0 || now() - lastGoneAt <= SKELETON_WINDOW_MS;
}

/** Test helper: forget every mark. */
export function resetSkeletonMarks() {
  marksMounted = 0;
  lastGoneAt = Number.NEGATIVE_INFINITY;
}

function cssTime(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return 0;
  return raw.endsWith('ms') ? n : n * 1000;
}

function cssValue(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** For a FadeIn that stands in a full-height column (auth and onboarding pages). */
export const FADE_COLUMN = 'flex flex-1 flex-col';

const PANEL = '[data-shell-panel]';

/**
 * What to fade. Opacity below 1 makes a stacking context, and the desktop panel (`ShellPanel`) is
 * `position: fixed` above the shell's aside: inside a fading wrapper it would sit under the
 * aside's background until the fade ends. So the wrapper itself never fades when it holds a
 * panel: its children do, one by one, and the panel fades on its own.
 */
export function fadeTargets(root: HTMLElement): HTMLElement[] {
  if (!root.querySelector(PANEL)) return [root];
  const out: HTMLElement[] = [];
  for (const child of Array.from(root.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.matches(PANEL) || !child.querySelector(PANEL)) out.push(child);
    else out.push(...fadeTargets(child));
  }
  return out;
}

export function FadeIn({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    if (!skeletonWasShown()) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const duration = cssTime('--duration-base');
    if (duration <= 0) return;
    const easing = cssValue('--ease-out') || 'ease-out';
    const animations = fadeTargets(el).map((t) =>
      t.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing }),
    );
    return () => animations.forEach((a) => a.cancel());
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
