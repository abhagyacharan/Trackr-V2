import { describe, expect, it } from 'vitest';
import { streakLabel, streakTitle } from './loaded-bar';

describe('streak text', () => {
  it('reads the label in words', () => {
    expect(streakLabel(3, 2, 4)).toBe('Streak: 3 weeks. This week 2 of 4 gym days.');
  });
  it('uses the singular for one week', () => {
    expect(streakLabel(1, 4, 4)).toBe('Streak: 1 week. This week 4 of 4 gym days.');
  });
  it('says there is no streak for the empty bar', () => {
    expect(streakLabel(0, 0, 4)).toBe('No streak yet. This week 0 of 4 gym days.');
  });
  it('titles the caption', () => {
    expect(streakTitle(3)).toBe('3-week streak');
    expect(streakTitle(0)).toBe('Streak starts this week');
  });
});
