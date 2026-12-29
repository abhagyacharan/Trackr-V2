/**
 * Where each plate is for a scroll position (0a Home). Pure: the page measures itself, this says
 * what the scene shows. Every distance is in CSS px of page scroll.
 *
 * A plate's life: it rolls in and covers the screen (`enter`), its section scrolls over it, then it
 * shrinks away and slides onto the bar (`seat`). Plate 0 rolls in at the end of the set count; the
 * others at the end of the runway that seats the plate before them.
 */

export type Span = { top: number; height: number };
export type PageLayout = {
  /** The canvas height (the large viewport: it does not change as a phone's address bar hides). */
  view: number;
  /** The first screen's height: its plates stand near its foot. */
  hero: number;
  /** Where the first screen's words end. */
  words: number;
  climb: Span;
  /** One runway after each of the four plate sections. */
  runways: readonly Span[];
  lift: Span;
  /** The line the plates stand on again above the footer's word. */
  floor: number;
};

export const PLATES = 4;
/** Share of the view height a roll-in and a seating take. */
export const ENTER = 0.66;
export const SEAT = 0.56;
/** A plate starts to leave once this much of the view still shows its section. */
const LEAVE_AT = 0.3;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ramp = (y: number, from: number, to: number) => clamp01((y - from) / (to - from));

/** Scroll position at which plate i has fully covered the screen. */
export function coveredAt(i: number, l: PageLayout): number {
  const s = i === 0 ? l.climb : l.runways[i - 1]!;
  return s.top + s.height - l.view;
}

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

/** How far the last runway has pulled back from the sleeve to the whole bar (0..1). */
export function pullBack(y: number, l: PageLayout): number {
  const seated = leavesAt(PLATES - 1, l) + SEAT * l.view;
  return ramp(y, seated + 0.04 * l.view, seated + 0.5 * l.view);
}

/** How many plates are on the bar. */
export const seatedCount = (y: number, l: PageLayout) =>
  Array.from({ length: PLATES }, (_, i) => plateState(i, y, l).seat).filter((s) => s >= 1).length;
