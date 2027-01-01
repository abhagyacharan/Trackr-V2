import { describe, expect, it } from 'vitest';
import { exercise, setDto } from '@/modules/offline/fixtures.test-util';
import { averageFall, exerciseHeart, setHeart } from './heart-sets';

const START = '2026-12-14T18:00:00.000Z';
/** An instant `s` seconds after the start. */
const at = (s: number) => new Date(Date.parse(START) + s * 1000).toISOString();
/** A series of `n` empty steps with these values. */
const series = (n: number, values: Record<number, number>) =>
  Array.from({ length: n }, (_, i) => values[i] ?? null);

describe('setHeart', () => {
  it('is the highest value from 30 s before to 15 s after, less the value 60 s later', () => {
    // The set at 2:30 is step 10: steps 8 to 11 count.
    const s = series(30, { 7: 190, 8: 120, 9: 130, 10: 141, 11: 138, 12: 180, 14: 112 });
    expect(setHeart(s, START, at(150))).toEqual({ peak: 141, fall: 29 });
  });

  it('finds the peak at both edges of its window', () => {
    expect(setHeart(series(30, { 8: 150, 10: 140, 12: 110 }), START, at(150))).toEqual({
      peak: 150,
      fall: 40,
    });
    expect(setHeart(series(30, { 10: 140, 11: 150, 15: 120 }), START, at(150))).toEqual({
      peak: 150,
      fall: 30,
    });
    // one step further out on either side does not count
    expect(setHeart(series(30, { 7: 150, 12: 150, 11: 99, 15: 90 }), START, at(150))?.peak).toBe(
      99,
    );
  });

  it('the later of two equal peaks starts the minute', () => {
    const s = series(30, { 9: 140, 10: 140, 13: 130, 14: 110 });
    expect(setHeart(s, START, at(150))).toEqual({ peak: 140, fall: 30 });
  });

  it('takes the value a step before or after the minute when that one is missing', () => {
    expect(setHeart(series(30, { 10: 140, 13: 118 }), START, at(150))?.fall).toBe(22);
    expect(setHeart(series(30, { 10: 140, 15: 116 }), START, at(150))?.fall).toBe(24);
    expect(setHeart(series(30, { 10: 140, 13: 118, 14: 110 }), START, at(150))?.fall).toBe(30);
  });

  it('is null with no value within 15 s of the minute, or none around the set', () => {
    expect(setHeart(series(30, { 10: 140, 12: 118, 16: 100 }), START, at(150))).toBeNull();
    expect(setHeart(series(30, { 6: 140, 13: 118, 14: 100 }), START, at(150))).toBeNull();
    expect(setHeart([], START, at(150))).toBeNull();
  });

  it('works at the start and the end of the workout', () => {
    expect(setHeart(series(6, { 0: 100, 4: 90 }), START, START)).toEqual({ peak: 100, fall: 10 });
    // the last set: the series ends before its minute is over
    expect(setHeart(series(12, { 10: 140, 11: 138 }), START, at(150))).toBeNull();
  });

  it('a heart rate that did not fall gives zero or less', () => {
    expect(setHeart(series(30, { 10: 120, 14: 126 }), START, at(150))?.fall).toBe(-6);
  });
});

describe('averageFall and exerciseHeart', () => {
  const a = exercise({ name: 'Bench press' });
  const b = exercise({ name: 'Plank' });
  const s = series(60, { 10: 140, 14: 110, 20: 150, 24: 121, 40: 130 });
  const sets = [
    setDto({ exerciseId: a.id, loggedAt: at(150) }),
    setDto({ exerciseId: a.id, loggedAt: at(300) }),
    setDto({ exerciseId: b.id, loggedAt: at(600) }), // nothing a minute later
  ];

  it('averages the sets that have one', () => {
    expect(averageFall(s, START, sets)).toBe(30); // 30 and 29
    expect(averageFall([], START, sets)).toBeNull();
    expect(averageFall(s, START, [])).toBeNull();
  });

  it('gives each exercise its highest peak and mean fall, and leaves out one with none', () => {
    const out = exerciseHeart({
      workout: { startedAt: START },
      sets,
      heart: { series: s },
    } as unknown as Parameters<typeof exerciseHeart>[0]);
    expect([...out]).toEqual([[a.id, { peak: 150, fall: 30 }]]);
  });
});
