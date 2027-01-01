import { describe, expect, it } from 'vitest';
import type { HeartReading } from '@/modules/activity/health';
import type { Pause } from '@/modules/workouts/types';
import { heartCollector } from './workout-heart';

// The pure reduction of readings to one value per 15 s (spec m8-workouts "wp3").

const START = Date.parse('2027-01-02T10:00:00.400Z');
const iso = (s: number) => new Date(START + s * 1000).toISOString();
const r = (s: number, bpm: number): HeartReading => ({ at: START + s * 1000, bpm });

function reduce(lengthS: number, readings: HeartReading[], pauses: Pause[] = []) {
  const c = heartCollector({
    startedAt: new Date(START),
    endedAt: new Date(START + lengthS * 1000),
    pauses,
  });
  c.add(readings);
  return c.result();
}

describe('heartCollector', () => {
  it('averages each step, rounded, and leaves a step without a reading null', () => {
    const got = reduce(60, [r(0, 100), r(5, 101), r(14.9, 103), r(15, 120), r(45, 140)]);
    expect(got.series).toEqual([101, 120, null, 140]);
    expect(got.maxBpm).toBe(140);
  });

  it('the average is fair in time: a dense step does not outweigh a sparse one', () => {
    const dense = Array.from({ length: 15 }, (_, i) => r(i, 160));
    expect(reduce(30, [...dense, r(20, 100)])).toMatchObject({ avgBpm: 130, maxBpm: 160 });
  });

  it('ignores readings before the start, at the end and after it', () => {
    const got = reduce(30, [r(-0.1, 200), r(0, 90), r(29.9, 92), r(30, 200), r(500, 200)]);
    expect(got).toMatchObject({ series: [90, 92], avgBpm: 91, maxBpm: 92 });
  });

  it('takes pages in any order, and the same reading twice changes nothing', () => {
    const readings = [r(0, 90), r(5, 99), r(16, 130), r(31, 110)];
    const once = reduce(45, readings);
    expect(reduce(45, [...readings].reverse())).toEqual(once);
    expect(reduce(45, [...readings, ...readings])).toEqual(once);
  });

  it('pauses: whole paused steps leave the average, readings in them the maximum, never the series', () => {
    // Paused from 15 to 40 s: the step 15..30 wholly, 30..45 only in part.
    const pauses = [{ from: iso(15), to: iso(40) }];
    const got = reduce(60, [r(0, 100), r(20, 180), r(35, 170), r(42, 130), r(50, 110)], pauses);
    expect(got.series).toEqual([100, 180, 150, 110]);
    expect(got.avgBpm).toBe(120);
    expect(got.maxBpm).toBe(130);
  });

  it('a pause that runs to the end covers the short last step', () => {
    const got = reduce(35, [r(0, 100), r(20, 120), r(32, 60)], [{ from: iso(30), to: iso(35) }]);
    expect(got).toMatchObject({ series: [100, 120, 60], avgBpm: 110, maxBpm: 120 });
  });

  it('readings only inside a pause: no average and no maximum', () => {
    const got = reduce(30, [r(20, 90)], [{ from: iso(15), to: iso(30) }]);
    expect(got).toMatchObject({ avgBpm: null, maxBpm: null, series: [null, 90] });
  });

  it('reaches the end only with a reading in the last minute', () => {
    expect(reduce(600, [r(0, 90), r(539.9, 90)]).reachesEnd).toBe(false);
    expect(reduce(600, [r(540, 90)]).reachesEnd).toBe(true);
    expect(reduce(600, [r(601, 90)])).toMatchObject({ reachesEnd: false, hasReadings: false });
  });

  it('no readings at all: null everywhere, one null per step', () => {
    expect(reduce(31, [])).toEqual({
      avgBpm: null,
      maxBpm: null,
      series: [null, null, null],
      hasReadings: false,
      reachesEnd: false,
    });
  });

  it('a day at one reading a second', () => {
    const day = 86_400;
    const c = heartCollector({
      startedAt: new Date(START),
      endedAt: new Date(START + day * 1000),
      pauses: [],
    });
    for (let from = 0; from < day; from += 10_000) {
      const n = Math.min(10_000, day - from);
      c.add(Array.from({ length: n }, (_, i) => r(from + i, 100)));
    }
    const got = c.result();
    expect(got.series).toHaveLength(5760);
    expect(got).toMatchObject({ avgBpm: 100, maxBpm: 100, reachesEnd: true });
  });
});
