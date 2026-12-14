import { describe, expect, it } from 'vitest';
import { tabFromPath } from './tabs';

describe('tabFromPath', () => {
  it('finds the tab of a path and of its sub-pages', () => {
    expect(tabFromPath('/today')).toBe('today');
    expect(tabFromPath('/progress')).toBe('progress');
    expect(tabFromPath('/progress/bench')).toBe('progress');
    expect(tabFromPath('/settings/split')).toBe('settings');
  });
  it('is null outside the tabs', () => {
    expect(tabFromPath(null)).toBeNull();
    expect(tabFromPath('/')).toBeNull();
    expect(tabFromPath('/onboarding')).toBeNull();
    expect(tabFromPath('/todayx')).toBeNull();
  });
});
