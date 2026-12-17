import { getActivity } from '@/server/data/activity';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user (spec m3-activity "Frozen contracts").
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/** GET /api/activity → { ok: true, data: ActivityDto } for the signed-in user (3a). */
export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  try {
    return ok(await getActivity(userId));
  } catch (err) {
    console.error('[activity] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
