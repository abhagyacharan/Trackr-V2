import { getProgress } from '@/server/data/progress';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user (spec m2-progress-habits "Frozen contracts").
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/** GET /api/progress → { ok: true, data: ProgressDto } for the signed-in user (2a). */
export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  try {
    return ok(await getProgress(userId));
  } catch (err) {
    console.error('[progress] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
