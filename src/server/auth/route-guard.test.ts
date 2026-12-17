import { describe, expect, it } from 'vitest';
import { routeRedirect } from './route-guard';

describe('routeRedirect, signed out', () => {
  it.each([
    ['/today', '', '/signin?next=%2Ftoday'],
    ['/today', '?date=2026-12-14', '/signin?next=%2Ftoday%3Fdate%3D2026-12-14'],
    ['/progress', '', '/signin?next=%2Fprogress'],
    ['/progress/lift/abc', '', '/signin?next=%2Fprogress%2Flift%2Fabc'],
    ['/activity', '', '/signin?next=%2Factivity'],
    ['/settings', '', '/signin?next=%2Fsettings'],
    ['/settings/split', '', '/signin?next=%2Fsettings%2Fsplit'],
    ['/onboarding', '', '/signin?next=%2Fonboarding'],
    ['/onboarding/week', '', '/signin?next=%2Fonboarding%2Fweek'],
  ])('%s%s goes to %s', (path, search, want) => {
    expect(routeRedirect(path, search, false)).toBe(want);
  });

  it.each([
    '/',
    '/signin',
    '/signup',
    '/forgot',
    '/reset',
    '/verify',
    '/todayish',
    '/privacy',
    '/terms',
  ])('lets %s through', (path) => {
    expect(routeRedirect(path, '', false)).toBeNull();
  });
});

describe('routeRedirect, signed in (cookie present)', () => {
  it.each(['/', '/signin', '/signup'])('%s goes to /today', (path) => {
    expect(routeRedirect(path, '?next=/settings', true)).toBe('/today');
  });

  it.each([
    '/today',
    '/settings',
    '/onboarding/about',
    '/forgot',
    '/reset',
    '/verify',
    '/privacy',
    '/terms',
  ])('lets %s through', (path) => {
    expect(routeRedirect(path, '', true)).toBeNull();
  });

  it('lets /signin?expired=1 through so a stale cookie cannot loop', () => {
    expect(routeRedirect('/signin', '?next=%2Ftoday&expired=1', true)).toBeNull();
    expect(routeRedirect('/signup', '?expired=1', true)).toBe('/today');
  });
});
