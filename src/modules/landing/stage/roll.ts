/**
 * Plates standing on a floor, rolling along it (0a Home's hero and footer). One dimension: each
 * plate has a place it drifts back to, plates in the same lane knock into each other. Pure.
 */

export type Roller = {
  x: number;
  v: number;
  /** Where it comes to rest. */
  home: number;
  r: number;
  /** Plates collide only within a lane. */
  lane: number;
  /** While dragged: where the pointer wants its centre. */
  grab: number | null;
};

const PULL = 9; // drift home, 1/s²
const DRAG = 2.1; // rolling friction, 1/s
const BOUNCE = 0.55;
const MAX_STEP = 1 / 120;

/** Moves the plates by dt seconds. Returns the hardest knock (relative speed, px/s; 0 for none). */
export function stepRollers(all: Roller[], dt: number): number {
  let hit = 0;
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) {
    const h = Math.min(MAX_STEP, left);
    left -= h;
    for (const b of all) {
      if (b.grab != null) {
        // follow the pointer closely, keeping a speed so letting go throws it
        b.v = Math.max(-6000, Math.min(6000, (b.grab - b.x) * 22));
      } else {
        b.v += (-(b.x - b.home) * PULL - b.v * DRAG) * h;
      }
      b.x += b.v * h;
    }
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        let a = all[i]!,
          b = all[j]!;
        if (a.lane !== b.lane) continue;
        if (a.x > b.x) [a, b] = [b, a];
        const overlap = a.r + b.r - (b.x - a.x);
        if (overlap <= 0) continue;
        const wa = a.grab != null ? 0 : 1,
          wb = b.grab != null ? 0 : 1,
          w = wa + wb || 1;
        a.x -= (overlap * wa) / w;
        b.x += (overlap * wb) / w;
        const closing = a.v - b.v;
        if (closing <= 0) continue;
        hit = Math.max(hit, closing);
        const j1 = ((1 + BOUNCE) * closing) / w;
        a.v -= j1 * wa;
        b.v += j1 * wb;
      }
  }
  return hit;
}

export const atRest = (all: readonly Roller[]) =>
  all.every((b) => b.grab == null && Math.abs(b.v) < 0.6 && Math.abs(b.x - b.home) < 0.6);
