import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { clamp, plateBody, plateHub, sleeve } from './geometry';
import {
  barOffset,
  coveredAt,
  coveringPlate,
  leavesAt,
  plateState,
  seatedCount,
  type PageLayout,
} from './timeline';

const V = 900;
/** A page laid out like the real one: hero, logging, bar, set count, PRs, bar, two more of each. */
function page(section = 1200): PageLayout {
  let y = 0;
  const put = (height: number) => {
    const s = { top: y, height };
    y += height;
    return s;
  };
  const hero = put(1.9 * V);
  put(section);
  const r0 = put(1.65 * V);
  const climb = put(2.5 * V);
  put(section);
  const r1 = put(2.15 * V);
  put(section);
  const r2 = put(2.15 * V);
  put(section);
  const r3 = put(1.65 * V);
  return { view: V, enters: [hero, climb, r1, r2], runways: [r0, r1, r2, r3] };
}

describe('timeline', () => {
  const l = page();
  const end = l.runways[3]!.top + l.runways[3]!.height;

  it('leaves the first screen alone, then covers the screen before each section arrives', () => {
    expect(plateState(0, 0, l)).toEqual({ enter: 0, seat: 0 });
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

  it('loads the bar one pair at a time and never unloads it going down', () => {
    let last = 0;
    for (let y = 0; y < end; y += 25) {
      const n = seatedCount(y, l);
      expect(n - last === 0 || n - last === 1).toBe(true);
      last = n;
    }
    expect(last).toBe(4);
  });

  it('shows the bar only between sections, and takes it away with the page', () => {
    expect(barOffset(0, l)).toBeNull();
    expect(barOffset(coveredAt(0, l) + 10, l)).toBeNull();
    expect(barOffset(l.runways[0]!.top + 0.4 * V, l)).toBe(0);
    // the set count follows the first runway: the bar is scrolling off as it arrives, then gone
    expect(barOffset(l.enters[1]!.top - 0.5 * V, l)).toBeCloseTo(0.5 * V);
    expect(barOffset(l.enters[1]!.top + 0.5 * V, l)).toBeNull();
    expect(barOffset(end + V, l)).toBeNull();
  });
});

describe('geometry', () => {
  /** Six times the signed volume: negative when a closed shape is inside out. */
  const volume = (g: BufferGeometry) => {
    const p = g.attributes.position!;
    const at = (k: number) => new Vector3().fromBufferAttribute(p, g.index ? g.index.getX(k) : k);
    let sum = 0;
    for (let k = 0; k < (g.index?.count ?? p.count); k += 3)
      sum += at(k).dot(at(k + 1).cross(at(k + 2)));
    return sum;
  };

  it('has every part facing out, so no plate shows its far side through its near one', () => {
    for (const g of [plateBody(48), plateHub(48), sleeve(), clamp()])
      expect(volume(g)).toBeGreaterThan(0);
  });
});
