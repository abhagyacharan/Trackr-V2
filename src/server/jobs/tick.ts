import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../db';
import { googleConnection } from '../db/schema';
import { CLAIM_UNTIL, syncUser } from '../google/sync';

// The background job tick (architecture.md "Jobs"; spec m3-activity §2): every 60 s, started
// from instrumentation.ts in the Node runtime, claims due Fitbit connections with one
// conditional UPDATE and syncs each. One failure never stops the others.

export const TICK_MS = 60_000;
/** Connections claimed per tick. */
export const CLAIM_LIMIT = 10;

const due = () =>
  and(
    eq(googleConnection.status, 'active'),
    lte(googleConnection.nextSyncAt, sql`now()`),
    or(isNull(googleConnection.claimedUntil), lte(googleConnection.claimedUntil, sql`now()`)),
  );

/**
 * Claims up to `limit` active connections whose next sync is due and that no one holds
 * (claimed_until null or past): sets claimed_until = now() + 5 min and returns their user ids.
 * One UPDATE … RETURNING. The candidates are picked once in a MATERIALIZED CTE (a plain
 * `IN (subquery … LIMIT n)` may be re-run by the planner and claim more than n), rows another
 * tick has locked are skipped, and the WHERE is checked again on each locked row, so two ticks
 * never claim the same row.
 */
export async function claimDue(limit = CLAIM_LIMIT): Promise<string[]> {
  const g = googleConnection;
  const rows = await db.execute<{ user_id: string }>(sql`
    with picked as materialized (
      select ${g.userId} as user_id from ${g}
      where ${due()}
      order by ${g.nextSyncAt}
      limit ${limit}
      for update skip locked
    )
    update ${g} set claimed_until = ${CLAIM_UNTIL}
    from picked
    where ${g.userId} = picked.user_id and ${due()}
    returning ${g.userId} as user_id
  `);
  return Array.from(rows, (r) => r.user_id);
}

/** One tick: claim, then sync each claimed user in turn. */
export async function runTick(
  opts: { limit?: number; sync?: typeof syncUser } = {},
): Promise<{ claimed: number; failed: number }> {
  const sync = opts.sync ?? syncUser;
  const ids = await claimDue(opts.limit);
  let failed = 0;
  for (const userId of ids) {
    try {
      const r = await sync(userId);
      if (r.error) failed += 1;
    } catch (err) {
      failed += 1;
      console.error(
        '[jobs] fitbit.sync failed:',
        err instanceof Error ? err.name : 'unknown error',
      );
    }
  }
  return { claimed: ids.length, failed };
}

const globalForJobs = globalThis as unknown as { __trackrJobs?: ReturnType<typeof setInterval> };

/**
 * Starts the 60 s tick once per process (hot reload re-runs instrumentation; the interval is
 * kept on globalThis so there are never two). A tick still running when the next is due is
 * skipped. Returns false when it was already running.
 */
export function startJobs(): boolean {
  if (globalForJobs.__trackrJobs) return false;
  let running = false;
  globalForJobs.__trackrJobs = setInterval(() => {
    if (running) return;
    running = true;
    runTick()
      .catch((err) =>
        console.error('[jobs] tick failed:', err instanceof Error ? err.name : 'unknown error'),
      )
      .finally(() => {
        running = false;
      });
  }, TICK_MS);
  globalForJobs.__trackrJobs.unref?.();
  return true;
}

/** Stops the tick (tests). */
export function stopJobs(): void {
  if (globalForJobs.__trackrJobs) clearInterval(globalForJobs.__trackrJobs);
  globalForJobs.__trackrJobs = undefined;
}
