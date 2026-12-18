import { env, features } from '@/server/env';
import { createAuthRequest, pendingCookie } from '@/server/google/oauth';
import { sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 10 a hour per user (architecture.md "HTTP endpoints").
const limiter = createLimiter({ limit: 10, windowMs: 60 * 60_000 });

const to = (path: string, setCookie?: string) => {
  const headers = new Headers({
    location: new URL(path, env.BETTER_AUTH_URL).toString(),
    'cache-control': 'no-store',
  });
  if (setCookie) headers.append('set-cookie', setCookie);
  return new Response(null, { status: 302, headers });
};

/**
 * GET /api/google/connect → 302 to Google consent for the Health scopes (activity, sleep, health
 * metrics; PKCE S256, offline, prompt=consent), with state + verifier in a 10-minute httpOnly
 * cookie on /api/google.
 * Signed out → sign-in; Health API off or over the limit → /activity?error=failed.
 */
export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return to(`/signin?next=${encodeURIComponent('/activity')}`);
  if (!features(env).health) return to('/activity?error=failed');
  if (!limiter.take(userId).ok) return to('/activity?error=failed');

  const { url, pending } = createAuthRequest(userId);
  const headers = new Headers({ location: url, 'cache-control': 'no-store' });
  headers.append('set-cookie', pendingCookie(pending));
  return new Response(null, { status: 302, headers });
}
