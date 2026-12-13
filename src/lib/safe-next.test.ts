import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it.each([
    ['/today', '/today'],
    ['/today?x=1', '/today?x=1'],
    ['/settings/split#top', '/settings/split#top'],
    ['/onboarding/week', '/onboarding/week'],
  ])('keeps the same-origin path %s', (raw, want) => {
    expect(safeNext(raw)).toBe(want);
  });

  it.each([
    [null],
    [undefined],
    [''],
    ['today'],
    ['//evil.com'],
    ['///evil.com'],
    ['/\\evil'],
    ['/\\/evil.com'],
    ['\\\\evil.com'],
    ['https://x'],
    ['http://evil.com/today'],
    ['javascript:alert(1)'],
    ['/\t/evil.com'],
    ['/\n/evil.com'],
    ['/ /evil.com'],
    ['/' + 'a'.repeat(3000)],
  ])('falls back to /today for %j', (raw) => {
    expect(safeNext(raw)).toBe('/today');
  });
});
