import { describe, expect, it } from 'vitest';
import { chartHeight, nearestIndex, niceStep, xAt, xLabels, yScale } from './line-geometry';
import { sparkPoints } from './sparkline';

describe('niceStep', () => {
  it('rounds up to 1, 2, 2.5 or 5 × 10^k', () => {
    expect(niceStep(3.85)).toBe(5);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.2)).toBe(2);
    expect(niceStep(2.2)).toBe(2.5);
    expect(niceStep(0.3)).toBe(0.5);
    expect(niceStep(60)).toBe(100);
    expect(niceStep(0)).toBe(1);
  });
});

describe('yScale', () => {
  it('gives three labels on steps around the values', () => {
    const s = yScale([57.5, 60, 65, 72.9]);
    expect(s.ticks).toHaveLength(3);
    expect(s.lo).toBeLessThanOrEqual(57.5);
    expect(s.hi).toBeGreaterThanOrEqual(72.9);
    expect(s.ticks[1]).toBe((s.lo + s.hi) / 2);
    expect(s).toEqual({ lo: 55, hi: 85, ticks: [55, 70, 85] });
  });

  it('keeps whole numbers for reps and never goes below 0', () => {
    const s = yScale([8, 9, 12], true);
    expect(s.ticks.every(Number.isInteger)).toBe(true);
    expect(s.lo).toBeGreaterThanOrEqual(0);
    expect(yScale([0, 1]).lo).toBe(0);
  });

  it('opens a range around one repeated value', () => {
    const s = yScale([60, 60]);
    expect(s.lo).toBeLessThan(60);
    expect(s.hi).toBeGreaterThan(60);
    expect(s.ticks[1]).toBe(60);
  });
});

describe('x positions', () => {
  it('spreads points evenly and centres one', () => {
    expect(xAt(0, 3, 0, 100)).toBe(0);
    expect(xAt(1, 3, 0, 100)).toBe(50);
    expect(xAt(0, 1, 0, 100)).toBe(50);
  });

  it('finds the nearest point', () => {
    expect(nearestIndex(-20, 5, 0, 100)).toBe(0);
    expect(nearestIndex(30, 5, 0, 100)).toBe(1);
    expect(nearestIndex(500, 5, 0, 100)).toBe(4);
    expect(nearestIndex(50, 1, 0, 100)).toBe(0);
  });

  it('is taller on desktop', () => {
    expect(chartHeight(358)).toBe(210);
    expect(chartHeight(540)).toBe(280);
  });
});

describe('xLabels', () => {
  const x = (n: number) => (i: number) => xAt(i, n, 0, 300);

  it('labels the first and last day under 62 days', () => {
    const d = ['2026-10-16', '2026-11-02', '2026-12-07'];
    expect(xLabels(d, x(3))).toEqual([
      { i: 0, text: '16 Oct', anchor: 'start' },
      { i: 2, text: '7 Dec', anchor: 'end' },
    ]);
  });

  it('labels each month at its first point', () => {
    const d = ['2026-09-14', '2026-09-28', '2026-10-05', '2026-11-02', '2026-12-07'];
    expect(xLabels(d, x(5)).map((l) => [l.i, l.text])).toEqual([
      [0, 'Sep'],
      [2, 'Oct'],
      [3, 'Nov'],
      [4, 'Dec'],
    ]);
  });

  it('labels years over 13 months', () => {
    const d = ['2024-06-01', '2025-01-10', '2026-02-01'];
    expect(xLabels(d, x(3)).map((l) => l.text)).toEqual(['2024', '2025', '2026']);
  });

  it('drops labels that would overlap', () => {
    const d = ['2026-09-30', '2026-10-01', '2026-11-30', '2026-12-01'];
    // 4 points over 60 px: 20 px apart
    const labels = xLabels(d, (i) => xAt(i, 4, 0, 60), 36);
    expect(labels.map((l) => l.text)).toEqual(['Sep', 'Nov']);
  });

  it('labels one point', () => {
    expect(xLabels(['2026-12-07'], x(1))).toEqual([{ i: 0, text: '7 Dec', anchor: 'middle' }]);
  });
});

describe('sparkPoints', () => {
  it('fits the values in the 72 × 28 box, low at the bottom', () => {
    const p = sparkPoints([1, 2, 3]);
    expect(p[0]).toEqual([2, 25]);
    expect(p[2]).toEqual([70, 3]);
  });

  it('draws a flat line in the middle and one point in the centre', () => {
    expect(sparkPoints([5, 5]).map((q) => q[1])).toEqual([14, 14]);
    expect(sparkPoints([5])).toEqual([[36, 14]]);
    expect(sparkPoints([])).toEqual([]);
  });
});
