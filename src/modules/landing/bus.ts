import type { LiftEvent } from './stage/lift-sim';

/**
 * The thin line between the page's own controls (React) and the 3D stage, which loads later or
 * never. `live` is true once the stage draws.
 */
type LiftListener = (e: Exclude<LiftEvent, null> | 'ready') => void;

let hold: ((on: boolean) => void) | null = null;
const listeners = new Set<LiftListener>();

export const stageBus = {
  /** The stage takes the hold button while it is running. */
  connect(fn: ((on: boolean) => void) | null) {
    hold = fn;
    listeners.forEach((l) => l('ready'));
  },
  get live() {
    return hold !== null;
  },
  hold: (on: boolean) => hold?.(on),
  emit: (e: Exclude<LiftEvent, null>) => listeners.forEach((l) => l(e)),
  onLift(l: LiftListener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
