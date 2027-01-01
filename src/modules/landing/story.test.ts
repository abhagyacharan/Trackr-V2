import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/modules/exercises/catalog';
import { readTo } from './reveal';
import {
  accessMailto,
  setsCsv,
  benchChart,
  CLIMB,
  CLIMB_BEFORE,
  hypnogram,
  loadedKg,
  nightAt,
  prKinds,
  prToday,
  SPLIT_DAYS,
} from './story';

describe('0a Home story', () => {
  it('loads the bar to 160 kg with real calibrated plates', () => {
    expect([0, 1, 2, 3, 4].map(loadedKg)).toEqual([20, 50, 100, 140, 160]);
  });

  it('turns red on the third set only, by the app’s own PR rules', () => {
    const today = CLIMB.map((s) => ({
      date: '2026-12-13',
      kg: Number(s.kg),
      reps: Number(s.reps),
    }));
    expect(prKinds([...CLIMB_BEFORE, ...today]).slice(-3)).toEqual([null, null, 'e1rm']);
  });

  it('calls a PR only when last time is beaten, on every lift you can pick', () => {
    for (const lift of Object.values(SPLIT_DAYS).flat()) {
      const last = lift.past.at(-1)!;
      expect(prToday(lift.past, [last]), lift.name).toBe(-1);
      const more = { kg: last.kg + 2.5, reps: last.reps };
      expect(prToday(lift.past, [more]), lift.name).toBe(0);
      expect(prToday(lift.past, [more, more]), lift.name).toBe(0);
    }
  });

  it('hands the PR on when the same day beats it again, and back when that set is deleted', () => {
    const { past } = SPLIT_DAYS.Push[0];
    const sets = [65, 67.5, 70].map((kg) => ({ kg, reps: 5 }));
    expect([1, 2, 3].map((n) => prToday(past, sets.slice(0, n)))).toEqual([0, 1, 2]);
    expect(prToday(past, [...sets, { kg: 60, reps: 5 }])).toBe(2);
    expect(prToday(past, sets.slice(0, 2))).toBe(1);
  });

  it('has four lifts a day, named as in the app’s catalogue', () => {
    const names = new Set(CATALOG.map((e) => e.name));
    for (const day of Object.values(SPLIT_DAYS)) {
      expect(day).toHaveLength(4);
      for (const lift of day) expect(names, lift.name).toContain(lift.name);
    }
  });

  it('reads a text in as it scrolls up the screen', () => {
    expect(readTo(1000, 1000)).toBe(0);
    expect(readTo(500, 1000)).toBe(1);
    expect(readTo(760, 1000)).toBeCloseTo(0.5);
  });

  it('draws the bench chart inside its box with some PRs and some ordinary days', () => {
    const { points, path } = benchChart(1000, 400);
    expect(path.startsWith('M40')).toBe(true);
    for (const p of points) {
      expect(p.y).toBeGreaterThanOrEqual(70);
      expect(p.y).toBeLessThanOrEqual(370);
    }
    const prs = points.filter((p) => p.pr).length;
    expect(prs).toBeGreaterThan(4);
    expect(prs).toBeLessThan(points.length);
  });

  it('draws the night from 23:18 to 06:52 across the box', () => {
    const { path, labels } = hypnogram();
    expect(path.startsWith('M60 30')).toBe(true);
    expect(path).toContain('H1380.0');
    expect(labels.map(([n]) => n)).toEqual(['Awake', 'REM', 'Light', 'Deep']);
  });

  it('draws the same night narrower for phones', () => {
    const { path, rows } = hypnogram({ x0: 52, x1: 364, k: 0.8 });
    expect(path.startsWith('M52 24')).toBe(true);
    expect(path).toContain('H364.0');
    expect(rows).toEqual([24, 68, 112, 160]);
  });

  it('reads the night at a minute, over midnight', () => {
    expect(nightAt(0)).toMatchObject({ stage: 'Awake', clock: '23:18' });
    expect(nightAt(60)).toMatchObject({ stage: 'Deep sleep', clock: '00:18' });
    expect(nightAt(9999)).toMatchObject({ stage: 'Awake', clock: '06:52' });
  });

  it('writes an access request email with the subject filled in', () => {
    const href = accessMailto('maker@example.com');
    expect(href.startsWith('mailto:maker@example.com?subject=Trackr%20Fitbit%20access&body=')).toBe(
      true,
    );
  });
});

describe('the export sample', () => {
  it('ends with the demo bench press, PRs marked by the app', () => {
    expect(setsCsv({ date: '2026-12-13', kg: 65, reps: 5 }).split('\n')).toEqual([
      'date,reps,pr_kind,weight_kg',
      '2026-11-30,6,both,60',
      '2026-12-07,5,both,62.5',
      '2026-12-13,5,both,65',
    ]);
  });
});
