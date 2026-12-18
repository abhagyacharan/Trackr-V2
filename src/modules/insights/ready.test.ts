import { describe, expect, it } from 'vitest';
import { addDays } from '@/modules/today/dates';
import { computeReady } from './ready';
import type { HealthPoint, ReadyMetric } from './types';

const TODAY = '2026-12-18';
const ago = (n: number) => addDays(TODAY, -n);

const point = (
  date: string,
  sleepMin: number | null,
  hrvMs: number | null,
  restingHr: number | null,
): HealthPoint => ({ date, sleepMin, hrvMs, restingHr });

/** `nights` steady nights (sleep 420, hrv 40, rhr 55) on the days before today. */
const history = (nights: number, p: Partial<HealthPoint> = {}): HealthPoint[] =>
  Array.from({ length: nights }, (_, i) => ({
    ...point(ago(i + 1), 420, 40, 55),
    ...p,
    date: ago(i + 1),
  }));

const metric = (dto: ReturnType<typeof computeReady>, key: ReadyMetric['key']) => {
  if (dto.state !== 'ready') throw new Error(`state ${dto.state}`);
  return dto.metrics.find((m) => m.key === key)!;
};

describe('computeReady: not enough history', () => {
  it('counts nights with any value in the 30 days before today', () => {
    const days = [
      ...history(9),
      point(ago(10), null, null, null), // nothing: not a night
      point(ago(11), null, 35, null), // HRV only: a night
      point(ago(31), 420, 40, 55), // outside the window
      point(TODAY, 400, 40, 55), // today is not history
    ];
    expect(computeReady(days, TODAY)).toEqual({ state: 'history', nights: 10, need: 14 });
  });

  it('says history before waiting', () => {
    expect(computeReady(history(5), TODAY)).toEqual({ state: 'history', nights: 5, need: 14 });
  });

  it('is history with no data at all', () => {
    expect(computeReady([], TODAY)).toEqual({ state: 'history', nights: 0, need: 14 });
  });
});

describe('computeReady: waiting', () => {
  it('waits while today has no sleep, HRV or resting HR', () => {
    const all = ['sleep', 'hrv', 'rhr'];
    expect(computeReady(history(20), TODAY)).toEqual({ state: 'waiting', keys: all });
    expect(computeReady([...history(20), point(TODAY, null, null, null)], TODAY)).toEqual({
      state: 'waiting',
      keys: all,
    });
  });
});

describe('computeReady: grants', () => {
  const HEART = { sleep: false, heart: true };
  const SLEEP = { sleep: true, heart: false };

  it('heart only: no sleep row, and it waits for the heart readings alone', () => {
    // sleep today but no heart yet: still waiting, for HRV and resting HR
    expect(computeReady([...history(20), point(TODAY, 400, null, null)], TODAY, HEART)).toEqual({
      state: 'waiting',
      keys: ['hrv', 'rhr'],
    });
    const dto = computeReady([...history(20), point(TODAY, 300, 40, 55)], TODAY, HEART);
    if (dto.state !== 'ready') throw new Error(dto.state);
    expect(dto.metrics.map((m) => m.key)).toEqual(['hrv', 'rhr']);
    // the short night does not count against an ungranted metric
    expect(dto.word).toBe('normal');
  });

  it('sleep only: one metric, waits for sleep alone', () => {
    expect(computeReady([...history(20), point(TODAY, null, 40, 55)], TODAY, SLEEP)).toEqual({
      state: 'waiting',
      keys: ['sleep'],
    });
    const dto = computeReady([...history(20), point(TODAY, 330, 40, 55)], TODAY, SLEEP);
    if (dto.state !== 'ready') throw new Error(dto.state);
    expect(dto.metrics.map((m) => m.key)).toEqual(['sleep']);
    expect(dto.word).toBe('below');
  });

  it('counts only nights with a granted value', () => {
    const days = history(20, { sleepMin: null }); // heart values only
    expect(computeReady(days, TODAY, SLEEP)).toEqual({ state: 'history', nights: 0, need: 14 });
    expect(computeReady(days, TODAY, HEART)).toEqual({ state: 'waiting', keys: ['hrv', 'rhr'] });
  });
});

describe('computeReady: ready', () => {
  it('is normal when today is inside every band', () => {
    const dto = computeReady([...history(30), point(TODAY, 400, 38, 57)], TODAY);
    expect(dto).toMatchObject({ state: 'ready', word: 'normal', basedOn: 30 });
    expect(metric(dto, 'sleep')).toMatchObject({
      today: 400,
      normal: 420,
      band: [375, 465],
      side: 'normal',
    });
    expect(metric(dto, 'hrv')).toMatchObject({ normal: 40, band: [36, 44], side: 'normal' });
    expect(metric(dto, 'rhr')).toMatchObject({ normal: 55, band: [52, 58], side: 'normal' });
  });

  it('lists sleep, HRV, resting HR in that order', () => {
    const dto = computeReady([...history(20), point(TODAY, 400, 38, 57)], TODAY);
    if (dto.state !== 'ready') throw new Error();
    expect(dto.metrics.map((m) => m.key)).toEqual(['sleep', 'hrv', 'rhr']);
  });

  it('is well rested when something is better and nothing worse', () => {
    const dto = computeReady([...history(20), point(TODAY, 480, 40, 51)], TODAY);
    expect(dto).toMatchObject({ state: 'ready', word: 'well', basedOn: 20 });
    expect(metric(dto, 'sleep').side).toBe('better');
    expect(metric(dto, 'rhr').side).toBe('better'); // lower resting HR is better
    expect(metric(dto, 'hrv').side).toBe('normal');
  });

  it('is below when worse outnumbers better', () => {
    const dto = computeReady([...history(20), point(TODAY, 340, 31, 55)], TODAY);
    expect(dto).toMatchObject({ word: 'below' });
    expect(metric(dto, 'sleep').side).toBe('worse');
    expect(metric(dto, 'hrv').side).toBe('worse');
  });

  it('treats a higher resting HR as worse and higher HRV as better', () => {
    const dto = computeReady([...history(20), point(TODAY, 420, 50, 59)], TODAY);
    expect(metric(dto, 'rhr').side).toBe('worse');
    expect(metric(dto, 'hrv').side).toBe('better');
    expect(dto).toMatchObject({ word: 'normal' }); // one worse, one better
  });

  it('keeps the band edges inside normal', () => {
    const dto = computeReady([...history(20), point(TODAY, 375, 44, 58)], TODAY);
    expect(metric(dto, 'sleep').side).toBe('normal');
    expect(metric(dto, 'hrv').side).toBe('normal');
    expect(metric(dto, 'rhr').side).toBe('normal');
  });

  it('gives a null side for a metric missing today (HRV not synced)', () => {
    const dto = computeReady([...history(20), point(TODAY, 330, null, 55)], TODAY);
    expect(metric(dto, 'hrv')).toMatchObject({ today: null, normal: 40, side: null });
    expect(dto).toMatchObject({ word: 'below' });
  });

  it('has no normal for a metric with fewer than 14 values', () => {
    const days = [
      ...history(20, { hrvMs: null }),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => point(ago(n + 20), null, 40, null)),
      point(TODAY, 420, 30, 55),
    ];
    const hrv = metric(computeReady(days, TODAY), 'hrv');
    expect(hrv).toMatchObject({ today: 30, normal: null, band: null, side: null });
  });

  it('takes the median of the window, not the mean, and rounds it', () => {
    // 15 nights: 7 at 400, 8 at 431, plus one far-off night of 100 → 16 values, median (400+431)/2
    const days = [
      ...Array.from({ length: 7 }, (_, i) => point(ago(i + 1), 400, null, null)),
      ...Array.from({ length: 8 }, (_, i) => point(ago(i + 8), 431, null, null)),
      point(ago(16), 100, null, null),
      point(TODAY, 420, null, null),
    ];
    // sorted: 100, 400×7, 431×8 → middle two: 400 and 431 → 415.5 → 416
    expect(metric(computeReady(days, TODAY), 'sleep').normal).toBe(416);
  });

  it('builds a 14-day strip ending today with gaps as null', () => {
    const days = [...history(20), point(TODAY, 410, 41, 56)].filter((p) => p.date !== ago(3));
    const strip = metric(computeReady(days, TODAY), 'sleep').strip;
    expect(strip).toHaveLength(14);
    expect(strip[0]).toEqual({ date: ago(13), value: 420 });
    expect(strip[10]).toEqual({ date: ago(3), value: null });
    expect(strip[13]).toEqual({ date: TODAY, value: 410 });
  });

  it('ignores days after today and before the window for the normal', () => {
    const days = [
      ...history(20),
      ...Array.from({ length: 20 }, (_, i) => point(ago(31 + i), 900, 90, 90)),
      point(addDays(TODAY, 1), 900, 90, 90),
      point(TODAY, 420, 40, 55),
    ];
    const dto = computeReady(days, TODAY);
    expect(metric(dto, 'sleep').normal).toBe(420);
    expect(dto).toMatchObject({ basedOn: 20 });
  });
});
