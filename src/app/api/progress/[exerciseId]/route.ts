import { z } from 'zod';
import { isIsoDate } from '@/modules/today/dates';
import { getLift } from '@/server/data/progress';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user (spec m2-progress-habits "Frozen contracts").
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/** ?range=3m|1y|all (default 3m) &cursor=YYYY-MM-DD (the previous page's last date). */
const liftQuery = z.object({
  range: z.enum(['3m', '1y', 'all']).default('3m'),
  cursor: z.string().refine(isIsoDate).nullable().default(null),
});

/**
 * GET /api/progress/[exerciseId]?range=&cursor= → { ok: true, data: LiftDto } for one of the
 * signed-in user's exercises (2b). A missing, not-owned or malformed id answers the same 404.
 */
export async function GET(request: Request, ctx: { params: Promise<{ exerciseId: string }> }) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  const search = new URL(request.url).searchParams;
  const query = liftQuery.safeParse({
    range: search.get('range') ?? undefined,
    cursor: search.get('cursor') ?? undefined,
  });
  if (!query.success) return fail(400, 'invalid');

  const { exerciseId } = await ctx.params;
  try {
    const lift = await getLift(userId, exerciseId, query.data.range, query.data.cursor);
    return lift ? ok(lift) : fail(404, 'not_found');
  } catch (err) {
    console.error('[progress/lift] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
