import { getWorkoutSummary } from '@/server/data/workouts';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user, as /api/progress.
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/**
 * GET /api/workouts/[id] → { ok: true, data: WorkoutSummary } for one of the signed-in user's
 * workouts (3d). A missing, not-owned or malformed id answers the same 404.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  const { id } = await ctx.params;
  try {
    const summary = await getWorkoutSummary(userId, id);
    return summary ? ok(summary) : fail(404, 'not_found');
  } catch (err) {
    console.error('[workouts/summary] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
