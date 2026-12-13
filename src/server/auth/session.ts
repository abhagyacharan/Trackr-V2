import { getSessionCookie } from 'better-auth/cookies';
import { headers } from 'next/headers';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/safe-next';
import { auth } from './auth';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  image: string | null;
};

/** The signed-in user (checked against the session table), or null. Once per request (cache). */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    emailVerified: u.emailVerified,
    image: u.image ?? null,
  };
});

/**
 * The signed-in user, or a redirect to `/signin?next=<path>` (plus `&expired=1` when a stale
 * session cookie is present) for pages and route handlers.
 * `next` is the path to come back to; anything that is not a same-origin path becomes /today.
 */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getUser();
  if (!user) {
    const target = `/signin?next=${encodeURIComponent(safeNext(next))}`;
    // A cookie without a live session (expired or revoked): tell 0d, and stop the proxy from
    // bouncing /signin back to /today because the cookie is still there.
    const stale = getSessionCookie(await headers()) != null;
    redirect(stale ? `${target}&expired=1` : target);
  }
  return user;
}
