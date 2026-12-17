import { claimManualSync, readSyncResult, syncUser } from '@/server/google/sync';
import { fail, isSameOrigin, ok, sessionUserId } from '@/server/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/activity/sync → { ok: true, data: ActivitySyncResult } (3a on open, 4f Sync now).
 * Signed in, same-origin, connected (else 404 like a missing resource). Runs the sync unless a
 * run for this user (this endpoint or the nightly tick) started under 5 minutes ago; then it
 * answers the last result. The limit lives on the row (claimed_until), so it holds across
 * processes.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail(403, 'forbidden');

  const userId = await sessionUserId(request);
  if (!userId) return fail(401, 'unauthenticated');

  try {
    const last = await readSyncResult(userId);
    if (last.status === 'none') return fail(404, 'not_found');
    if (!(await claimManualSync(userId))) return ok(last);
    return ok(await syncUser(userId));
  } catch (err) {
    console.error('[activity] sync failed:', err instanceof Error ? err.name : 'unknown error');
    return fail(500, 'failed');
  }
}
