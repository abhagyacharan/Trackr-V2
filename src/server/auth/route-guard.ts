import { safeNext } from '@/lib/safe-next';

/** App routes that need a session (and everything below them). */
const PROTECTED = ['/today', '/progress', '/activity', '/settings', '/onboarding'];
/** Routes a signed-in user skips straight past. */
const SIGNED_OUT_ONLY = ['/', '/signin', '/signup'];

const under = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/**
 * The proxy's decision from the cookie alone (pages check the session for real): the path to
 * redirect to, or null to let the request through. `/api`, `/_next`, static files, `/forgot`,
 * `/reset` and `/verify` are never redirected.
 */
/** Request header the proxy sets to the current path + search (read by the app layout). */
export const PATH_HEADER = 'x-trackr-path';

export function routeRedirect(
  pathname: string,
  search: string,
  hasSessionCookie: boolean,
): string | null {
  if (hasSessionCookie) {
    if (!SIGNED_OUT_ONLY.includes(pathname)) return null;
    // requireUser sends a stale cookie (session ended, cookie left behind) here with
    // expired=1; without this exception /signin and /today would redirect to each other.
    if (pathname === '/signin' && new URLSearchParams(search).get('expired') === '1') return null;
    return '/today';
  }
  if (PROTECTED.some((root) => under(pathname, root))) {
    const next = safeNext(pathname + search);
    return `/signin?next=${encodeURIComponent(next)}`;
  }
  return null;
}
