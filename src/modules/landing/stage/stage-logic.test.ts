import { describe, expect, it } from 'vitest';
import { LOCK_HEIGHT, liftAtRest, newLift, stepLift, type LiftEvent } from './lift-sim';
import { atRest, stepRollers, type Roller } from './roll';
import {
  coveredAt,
  coveringPlate,
  leavesAt,
  plateState,
  pullBack,
  seatedCount,
  type PageLayout,
} from './timeline';

const V = 900;
/** A page laid out like the real one: climb, then section + runway four times. */
function page(section = 1200, runway = 2 * V): PageLayout {
  const climb = { top: V, height: 2.5 * V };
  let y = climb.top + climb.height;
  const runways = Array.from({ length: 4 }, () => {
    const s = { top: y + section, height: runway };
    y = s.top + s.height;
    return s;
  });
  return {
    view: V,
    hero: V,
    words: V / 2,
    climb,
    runways,
    lift: { top: y + V, height: V },
    floor: y + 4 * V,
  };
}

describe('timeline', () => {
  const l = page();

  it('covers the screen before a section arrives and leaves only as it goes', () => {
    for (let i = 0; i < 4; i++) {
      expect(plateState(i, coveredAt(i, l), l)).toEqual({ enter: 1, seat: 0 });
      expect(plateState(i, leavesAt(i, l), l).seat).toBe(0);
      expect(coveredAt(i, l)).toBeLessThan(leavesAt(i, l));
      expect(coveringPlate((coveredAt(i, l) + leavesAt(i, l)) / 2, l)).toBe(i);
    }
  });

  it('seats a plate before the next one rolls in', () => {
    for (let i = 0; i < 3; i++)
      for (let y = leavesAt(i, l); y < coveredAt(i + 1, l); y += 10)
        if (plateState(i + 1, y, l).enter > 0) expect(plateState(i, y, l).seat).toBe(1);
  });

  it('loads the bar one plate at a time and never unloads it going down', () => {
    let last = 0;
    for (let y = 0; y < l.lift.top; y += 25) {
      const n = seatedCount(y, l);
      expect(n).toBeGreaterThanOrEqual(last);
      expect(n - last).toBeLessThanOrEqual(1);
      last = n;
    }
    expect(last).toBe(4);
    expect(pullBack(l.lift.top, l)).toBe(1);
  });
});

describe('rolling plates', () => {
  const two = (): Roller[] => [
    { x: 0, v: 0, home: 0, r: 100, lane: 0, grab: null },
    { x: 260, v: 0, home: 260, r: 100, lane: 0, grab: null },
  ];
  const run = (all: Roller[], s: number) => {
    let hit = 0;
    for (let t = 0; t < s; t += 1 / 60) hit = Math.max(hit, stepRollers(all, 1 / 60));
    return hit;
  };

  it('knocks the next plate on, then everything drifts home', () => {
    const all = two();
    all[0]!.v = 1500;
    expect(run(all, 0.3)).toBeGreaterThan(100);
    expect(all[1]!.x).toBeGreaterThan(260);
    run(all, 12);
    expect(atRest(all)).toBe(true);
  });

  it('never overlaps in a lane, and passes in another', () => {
    const all = two();
    all[0]!.grab = 240;
    run(all, 1);
    expect(all[1]!.x - all[0]!.x).toBeGreaterThanOrEqual(199.9);
    const lanes = two();
    lanes[1]!.lane = 1;
    lanes[0]!.v = 3000;
    expect(run(lanes, 1)).toBe(0);
  });
});

describe('the lift', () => {
  const hold = (s: ReturnType<typeof newLift>, seconds: number, holding = true) => {
    const events: LiftEvent[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      const e = stepLift(s, holding, 1 / 60);
      if (e) events.push(e);
    }
    return events;
  };

  it('bends the bar, breaks from the floor and locks out in a couple of seconds', () => {
    const s = newLift();
    hold(s, 0.3);
    expect(s.h).toBe(0);
    expect(s.bend).toBeGreaterThan(0.1);
    expect(hold(s, 2.4)).toEqual(['break', 'lock']);
    expect(s.h).toBe(LOCK_HEIGHT);
  });

  it('drops when you let go early, and can be tried again', () => {
    const s = newLift();
    hold(s, 0.9);
    expect(s.phase).toBe('pulling');
    expect(hold(s, 4, false)[0]).toBe('fail');
    expect(liftAtRest(s)).toBe(true);
    expect(hold(s, 3)).toContain('lock');
  });

  it('does nothing until held', () => {
    const s = newLift();
    expect(hold(s, 1, false)).toEqual([]);
    expect(liftAtRest(s)).toBe(true);
  });
});
