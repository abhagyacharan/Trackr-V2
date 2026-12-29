import { describe, expect, it } from 'vitest';
import {
  accessMailto,
  BENCH,
  benchChart,
  benchPr,
  CLIMB,
  CLIMB_BEFORE,
  hypnogram,
  loadedKg,
  nightAt,
  prKinds,
} from './story';

describe('0a Home story', () => {
  it('loads the bar to 160 kg with real calibrated plates', () => {
    expect([0, 1, 2, 3, 4].map(loadedKg)).toEqual([20, 70, 110, 140, 160]);
  });

  it('turns red on the third set only, by the app’s own PR rules', () => {
    const today = CLIMB.map((s) => ({
      date: '2026-12-13',
      kg: Number(s.kg),
      reps: Number(s.reps),
    }));
    expect(prKinds([...CLIMB_BEFORE, ...today]).slice(-3)).toEqual([null, null, 'e1rm']);
  });

  it('calls a bench PR only when last time is beaten', () => {
    const last = BENCH.at(-1)!;
    expect(benchPr([last])).toBe(false);
    expect(benchPr([{ kg: last.kg + 2.5, reps: last.reps }])).toBe(true);
    expect(
      benchPr([
        { kg: 65, reps: 5 },
        { kg: 65, reps: 5 },
      ]),
    ).toBe(false);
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
