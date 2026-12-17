import { and, asc, eq, gt, or, sql } from 'drizzle-orm';
import { db } from './db';
import { appMeta, liftSet } from './db/schema';
import { recomputePrs } from './data/lifts';

// One-off: recompute the stored PR flags of every exercise that has sets, after the first-day
// rule changed (spec m5-polish: the best set of an exercise's first day is a PR). Runs once at
// start-up (src/instrumentation.ts); `app_meta` records that it ran, so later starts skip it.

/** The app_meta key that records the run. A new rule change needs a new key. */
export const PR_BACKFILL_KEY = 'backfill:pr-flags:first-day-best';

/** pg advisory lock id for this backfill (any constant no other code uses). */
const LOCK_ID = 5_170_001;

export type BackfillResult =
  { status: 'done'; exercises: number } | { status: 'already_done' } | { status: 'busy' };

/**
 * Recomputes PR flags for every (user, exercise) with sets, paging the pairs `batchSize` at a
 * time, with the existing per-exercise recompute (only changed rows are written).
 *
 * The outer transaction holds only the advisory lock (no row locks), so a second server starting
 * at the same time gets 'busy'. Each exercise is recomputed in its own short transaction on
 * another connection, so a sync that touches the same sets waits at most for one exercise, never
 * for the whole run. The completion row is written last: a crash part-way leaves some exercises
 * done (the recompute is idempotent) and the next start runs again. Logs no user data.
 */
export async function backfillPrFlags(batchSize = 200): Promise<BackfillResult> {
  return db.transaction(async (lockTx) => {
    const [lock] = await lockTx.execute<{ locked: boolean }>(
      sql`select pg_try_advisory_xact_lock(${LOCK_ID}) as locked`,
    );
    if (!lock?.locked) return { status: 'busy' } as const;

    const [done] = await db
      .select({ key: appMeta.key })
      .from(appMeta)
      .where(eq(appMeta.key, PR_BACKFILL_KEY));
    if (done) return { status: 'already_done' } as const;

    let exercises = 0;
    let after: { userId: string; exerciseId: string } | null = null;
    for (;;) {
      const page: { userId: string; exerciseId: string }[] = await db
        .selectDistinct({ userId: liftSet.userId, exerciseId: liftSet.exerciseId })
        .from(liftSet)
        .where(
          after
            ? or(
                gt(liftSet.userId, after.userId),
                and(eq(liftSet.userId, after.userId), gt(liftSet.exerciseId, after.exerciseId)),
              )
            : undefined,
        )
        .orderBy(asc(liftSet.userId), asc(liftSet.exerciseId))
        .limit(batchSize);
      for (const p of page) {
        await db.transaction((tx) => recomputePrs(tx, p.userId, p.exerciseId));
      }
      exercises += page.length;
      if (page.length < batchSize) break;
      after = page[page.length - 1]!;
    }

    await db
      .insert(appMeta)
      .values({ key: PR_BACKFILL_KEY, value: new Date().toISOString() })
      .onConflictDoNothing();
    return { status: 'done', exercises } as const;
  });
}

/** Runs the backfill at start-up; never throws (a failure is logged and retried next start). */
export async function runStartupBackfills(): Promise<void> {
  try {
    const r = await backfillPrFlags();
    if (r.status === 'done')
      console.log(`[backfill] PR flags recomputed (${r.exercises} exercises)`);
    else if (r.status === 'busy') console.log('[backfill] PR flags: another server is running it');
  } catch (err) {
    console.error('[backfill] PR flags failed:', err instanceof Error ? err.name : 'unknown error');
  }
}
