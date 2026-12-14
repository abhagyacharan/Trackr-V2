import { z } from 'zod';
import { MAX_MUTATIONS } from '@/modules/sync/schema';
import { applyMutations } from '@/server/data/sync';
import { fail, isSameOrigin, ok, sessionUserId } from '@/server/http';
import { createLimiter } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

// 60 requests a minute per user (architecture.md "HTTP endpoints").
const limiter = createLimiter({ limit: 60, windowMs: 60_000 });

/** 100 mutations of a few hundred bytes each fit easily. */
const MAX_BODY_BYTES = 256 * 1024;

// The envelope only: each mutation is checked on its own in applyMutations, so one bad
// mutation is rejected by its `mid` instead of blocking the whole queue.
const Envelope = z.object({
  mutations: z
    .array(z.looseObject({ mid: z.string() }))
    .min(1)
    .max(MAX_MUTATIONS),
});

/** POST /api/sync { mutations } → { ok: true, data: SyncResponse }. Signed-in, same-origin. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail(403, 'forbidden');

  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  const limit = limiter.take(userId);
  if (!limit.ok) return fail(429, 'rate_limited', { 'Retry-After': String(limit.retryAfterS) });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return fail(413, 'too_large');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, 'invalid');
  }
  const envelope = Envelope.safeParse(body);
  if (!envelope.success) return fail(400, 'invalid');

  try {
    return ok(await applyMutations(userId, envelope.data.mutations));
  } catch (err) {
    console.error('[sync] failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
