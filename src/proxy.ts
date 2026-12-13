import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { PATH_HEADER, routeRedirect } from '@/server/auth/route-guard';

/**
 * Cookie presence only (no database): signed-out visits to app routes go to
 * /signin?next=<path>, signed-in visits to /, /signin and /signup go to /today.
 * Pages still check the session for real (requireUser).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const target = routeRedirect(pathname, search, getSessionCookie(request) != null);
  if (target) return NextResponse.redirect(new URL(target, request.url), 302);
  // The app layout reads this to send a stale session back to the right page after sign-in.
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    '/',
    '/signin',
    '/signup',
    '/today/:path*',
    '/progress/:path*',
    '/activity/:path*',
    '/settings/:path*',
    '/onboarding/:path*',
  ],
};
