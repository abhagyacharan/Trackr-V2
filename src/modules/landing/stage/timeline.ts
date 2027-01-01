/**
 * Where each plate is for a scroll position (0a Home). Pure: the page measures itself, this says
 * what the scene shows. Every distance is in CSS px of page scroll.
 *
 * A plate's life: it rolls in and covers the screen (`enter`) at the end of the span before its
 * section, the section scrolls over it, then it rolls off and a pair of it slides onto the two ends of
 * the bar (`seat`) on the runway after it.
 */

export type Span = { top: number; height: number };
export type PageLayout = {
  /** The canvas height (the large viewport: it does not change as a phone's address bar hides). */
  view: number;
  /** What each plate rolls in over: the hero, the set count, then the runway before it. */
  enters: readonly Span[];
  /** One runway after each of the four plate sections. */
  runways: readonly Span[];
};

export const PLATES = 4;
/** Share of the view height a roll-in and a seating take. */
export const ENTER = 0.66;
export const SEAT = 0.7;
/** A plate starts to leave once this much of the view still shows its section. */
const LEAVE_AT = 0.3;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (y: number, from: number, to: number) => clamp01((y - from) / (to - from));
const pinnedUntil = (s: Span, l: PageLayout) => s.top + s.height - l.view;

/** Scroll position at which plate i has fully covered the screen. */
export const coveredAt = (i: number, l: PageLayout) => pinnedUntil(l.enters[i]!, l);

/** Scroll position at which plate i starts to leave for the bar. */
export const leavesAt = (i: number, l: PageLayout) => l.runways[i]!.top - LEAVE_AT * l.view;

export type PlateState = { enter: number; seat: number };

export function plateState(i: number, y: number, l: PageLayout): PlateState {
  const covered = coveredAt(i, l);
  const leaves = leavesAt(i, l);
  return {
    enter: ramp(y, covered - ENTER * l.view, covered),
    seat: ramp(y, leaves, leaves + SEAT * l.view),
  };
}

/** The plate section that owns the whole screen, or -1 between them. */
export function coveringPlate(y: number, l: PageLayout): number {
  for (let i = 0; i < PLATES; i++) if (y >= coveredAt(i, l) && y <= leavesAt(i, l)) return i;
  return -1;
}

/**
 * The bar: how far it has scrolled up with its runway, in px, or null while it is not on show.
 * It is out of sight behind a covering plate, and before the first plate leaves for it.
 */
export function barOffset(y: number, l: PageLayout): number | null {
  if (coveringPlate(y, l) >= 0) return null;
  let on = -1;
  for (let i = 0; i < PLATES; i++) if (y > leavesAt(i, l)) on = i;
  if (on < 0) return null;
  const up = Math.max(0, y - pinnedUntil(l.runways[on]!, l));
  return up < l.view * 1.1 ? up : null;
}

/** How many plates are on each end of the bar. */
export const seatedCount = (y: number, l: PageLayout) =>
  Array.from({ length: PLATES }, (_, i) => plateState(i, y, l).seat).filter((s) => s >= 1).length;
