import { describe, expect, it } from 'vitest';
import { accessMailto, hypnogram, platesOn, tallyCopy } from './story';

describe('0a Home story', () => {
  it('loads four plates over the hero, ending green', () => {
    expect(platesOn(0)).toBe(0);
    expect(platesOn(0.2)).toBe(1);
    expect(platesOn(1)).toBe(4);
    const seen = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(platesOn);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('says what the bar means at every count', () => {
    expect(tallyCopy(0).week).toBe('Empty bar');
    expect(tallyCopy(1).week).toBe('Week 1');
    expect(tallyCopy(2).why).toMatch(/light week/);
    expect(tallyCopy(4).week).toBe('4-week streak');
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

  it('writes an access request email with the subject filled in', () => {
    const href = accessMailto('maker@example.com');
    expect(href.startsWith('mailto:maker@example.com?subject=Trackr%20Fitbit%20access&body=')).toBe(
      true,
    );
  });
});
