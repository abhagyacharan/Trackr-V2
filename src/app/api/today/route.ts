import { InvalidDateError, getTodayBootstrap } from '@/server/data/today';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user (architecture.md "HTTP endpoints").
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/** GET /api/today?date=YYYY-MM-DD → { ok: true, data: TodayBootstrap } for the signed-in user. */
export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  const date = new URL(request.url).searchParams.get('date') ?? '';
  try {
    return ok(await getTodayBootstrap(userId, date));
  } catch (err) {
    if (err instanceof InvalidDateError) return fail(400, 'invalid_date');
    console.error('[today] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
