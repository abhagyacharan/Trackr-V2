import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { routeRedirect } from '@/server/auth/route-guard';

/**
 * Cookie presence only (no database): signed-out visits to app routes go to
 * /signin?next=<path>, signed-in visits to /, /signin and /signup go to /today.
 * Pages still check the session for real (requireUser).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const target = routeRedirect(pathname, search, getSessionCookie(request) != null);
  return target ? NextResponse.redirect(new URL(target, request.url), 302) : NextResponse.next();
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
