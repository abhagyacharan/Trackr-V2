import { WorkoutCursor } from '@/modules/workouts/schema';
import { listWorkouts } from '@/server/data/workouts';
import { fail, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user, as /api/progress.
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/**
 * GET /api/workouts?before= → { ok: true, data: WorkoutPage } for the signed-in user (3e):
 * finished workouts, newest first, 20 a page. `before` is the previous page's `next`.
 */
export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  const before = WorkoutCursor.nullable().safeParse(
    new URL(request.url).searchParams.get('before'),
  );
  if (!before.success) return fail(400, 'invalid');

  try {
    return ok(await listWorkouts(userId, before.data));
  } catch (err) {
    console.error('[workouts] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
