import { describe, expect, it } from 'vitest';
import { countPresent, mean, median, round } from './median';

describe('median', () => {
  it('is null with no present values', () => {
    expect(median([])).toBeNull();
    expect(median([null, undefined])).toBeNull();
  });
  it('takes the middle of an odd count, skipping nulls', () => {
    expect(median([5, null, 1, 3])).toBe(3);
  });
  it('takes the mean of the two middle values of an even count', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('mean and countPresent', () => {
  it('skip nulls', () => {
    expect(mean([1, null, 3])).toBe(2);
    expect(mean([null])).toBeNull();
    expect(countPresent([1, null, 0, undefined])).toBe(2);
  });
});

describe('round', () => {
  it('rounds to places and never gives -0', () => {
    expect(round(1.25, 1)).toBe(1.3);
    expect(round(2.4)).toBe(2);
    expect(Object.is(round(-0.01, 1), 0)).toBe(true);
  });
});
