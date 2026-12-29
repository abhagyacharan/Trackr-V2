/**
 * The lift at the end of 0a Home: hold and the bar bends, breaks from the floor, slows where a
 * deadlift slows, locks out. Let go early and it drops. Pure; units are plate radii and seconds.
 */

export type LiftPhase = 'floor' | 'pulling' | 'locked' | 'dropping';
export type LiftSim = {
  phase: LiftPhase;
  /** How hard you pull, 0..1. The plates leave the floor at 1. */
  pull: number;
  /** Height of the plates off the floor. */
  h: number;
  v: number;
  /** How far the bar's ends hang below its middle. */
  bend: number;
  bendV: number;
};
export type LiftEvent = 'break' | 'lock' | 'fail' | 'land' | null;

export const LOCK_HEIGHT = 1.5;
const SLACK_S = 0.42; // taking the slack out of the bar
const MAX_BEND = 0.28;
const GRAVITY = 26;

export const newLift = (): LiftSim => ({
  phase: 'floor',
  pull: 0,
  h: 0,
  v: 0,
  bend: 0,
  bendV: 0,
});

/** Bar speed at a height: quick off the floor, a grind past the knee, quick to lockout. */
export const barSpeed = (h: number) => {
  const p = h / LOCK_HEIGHT;
  return 1.75 - 1.25 * Math.exp(-(((p - 0.58) / 0.2) ** 2));
};

export function stepLift(s: LiftSim, holding: boolean, dt: number): LiftEvent {
  let event: LiftEvent = null;
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) {
    const h = Math.min(1 / 120, left);
    left -= h;
    if (s.phase === 'floor' && holding) s.phase = 'pulling';
    if (s.phase === 'pulling') {
      if (!holding) {
        s.phase = s.h > 0.02 ? 'dropping' : 'floor';
        if (s.phase === 'dropping') event = 'fail';
      } else if (s.pull < 1) {
        s.pull = Math.min(1, s.pull + h / SLACK_S);
        if (s.pull === 1) event = 'break';
      } else {
        s.v += (barSpeed(s.h) - s.v) * Math.min(1, h * 12);
        s.h += s.v * h;
        if (s.h >= LOCK_HEIGHT) {
          s.h = LOCK_HEIGHT;
          s.v = 0;
          s.phase = 'locked';
          s.bendV -= 2.4; // the ends whip as it stops
          event = 'lock';
        }
      }
    }
    if (s.phase === 'locked' && !holding) s.phase = 'dropping';
    if (s.phase === 'dropping') {
      s.v -= GRAVITY * h;
      s.h += s.v * h;
      if (s.h <= 0) {
        s.h = 0;
        if (s.v < -1.2) {
          s.bendV += s.v * 0.35;
          s.v *= -0.24;
          event = 'land';
        } else {
          s.v = 0;
          s.phase = 'floor';
        }
      }
    }
    if (s.phase === 'floor' || s.phase === 'dropping') s.pull = Math.max(0, s.pull - h * 5);
    const want = s.phase === 'pulling' || s.phase === 'locked' ? s.pull * MAX_BEND : 0;
    s.bendV += (-(s.bend - want) * 260 - s.bendV * 9) * h;
    s.bend += s.bendV * h;
  }
  return event;
}

export const liftAtRest = (s: LiftSim) =>
  s.phase === 'floor' && s.pull === 0 && Math.abs(s.bend) < 0.001 && Math.abs(s.bendV) < 0.01;
