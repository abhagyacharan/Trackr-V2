import { and, asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { computePrs } from '@/modules/lifts/pr';
import { db } from '@/server/db';
import { appMeta, liftSet } from '@/server/db/schema';
import { cleanup } from '../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync } from '../../tests/setup/lift-kit';
import { PR_BACKFILL_KEY, backfillPrFlags } from './backfill-prs';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  await db.delete(appMeta).where(eq(appMeta.key, PR_BACKFILL_KEY));
  await cleanup(userIds, ips);
});
const user = () => makeUser(ips, userIds);

// The test database is shared: start each test as if the backfill had never run.
beforeEach(async () => {
  await db.delete(appMeta).where(eq(appMeta.key, PR_BACKFILL_KEY));
});

const flagsOf = (userId: string, exerciseId: string) =>
  db
    .select({
      id: liftSet.id,
      date: liftSet.date,
      loggedAt: liftSet.loggedAt,
      weightG: liftSet.weightG,
      reps: liftSet.reps,
      prKind: liftSet.prKind,
      firstLog: liftSet.firstLog,
      e1rmG: liftSet.e1rmG,
    })
    .from(liftSet)
    .where(and(eq(liftSet.userId, userId), eq(liftSet.exerciseId, exerciseId)))
    .orderBy(asc(liftSet.date), asc(liftSet.loggedAt), asc(liftSet.id));

/** Flags as the old rule stored them: nothing on the first day. */
const makeStale = (userId: string) =>
  db
    .update(liftSet)
    .set({ prKind: null })
    .where(and(eq(liftSet.userId, userId), eq(liftSet.firstLog, true)));

const expectComputed = async (userId: string, exerciseId: string) => {
  const rows = await flagsOf(userId, exerciseId);
  const want = computePrs(rows);
  expect(rows.map((r) => [r.id, r.prKind, r.firstLog, r.e1rmG])).toEqual(
    want.map((r) => [r.id, r.prKind, r.firstLog, r.e1rmG]),
  );
  return rows;
};

describe('backfillPrFlags', () => {
  it('recomputes stale flags for every user and exercise, then records that it ran', async () => {
    const a = await user();
    const b = await user();
    const benchA = await addExercise(a.userId, 'Bench press');
    const squatA = await addExercise(a.userId, 'Squat');
    const benchB = await addExercise(b.userId, 'Bench press');
    await addExercise(a.userId, 'Never logged');
    await sync(a, [
      m.upsert({ exerciseId: benchA, date: '2025-11-01', weightG: 60_000, reps: 5 }),
      m.upsert({ exerciseId: benchA, date: '2025-11-01', weightG: 80_000, reps: 5 }),
      m.upsert({ exerciseId: benchA, date: '2025-11-03', weightG: 85_000, reps: 5 }),
      m.upsert({ exerciseId: squatA, date: '2025-11-02', weightG: 100_000, reps: 3 }),
    ]);
    await sync(b, [
      // B's bench is heavier: A's flags must not compare with it.
      m.upsert({ exerciseId: benchB, date: '2025-10-01', weightG: 0, reps: 10 }),
      m.upsert({ exerciseId: benchB, date: '2025-10-01', weightG: 0, reps: 12 }),
    ]);
    await makeStale(a.userId);
    await makeStale(b.userId);
    expect((await flagsOf(a.userId, benchA)).map((r) => r.prKind)).toEqual([null, null, 'both']);

    // Small batches, so paging is exercised.
    const r = await backfillPrFlags(1);
    expect(r.status).toBe('done');
    expect(r.status === 'done' && r.exercises).toBeGreaterThanOrEqual(3);

    const bench = await expectComputed(a.userId, benchA);
    expect(bench.map((x) => [x.firstLog, x.prKind])).toEqual([
      [true, null],
      [true, 'e1rm'],
      [false, 'both'],
    ]);
    expect((await expectComputed(a.userId, squatA)).map((x) => x.prKind)).toEqual(['e1rm']);
    expect((await expectComputed(b.userId, benchB)).map((x) => x.prKind)).toEqual([null, 'reps']);

    const [meta] = await db.select().from(appMeta).where(eq(appMeta.key, PR_BACKFILL_KEY));
    expect(meta?.value).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('runs once: a second run is a no-op', async () => {
    const a = await user();
    const ex = await addExercise(a.userId, 'Row');
    await sync(a, [m.upsert({ exerciseId: ex, date: '2025-11-01', weightG: 50_000, reps: 8 })]);
    expect((await backfillPrFlags()).status).toBe('done');

    // Stale again after the run: a second run must not touch it.
    await makeStale(a.userId);
    expect(await backfillPrFlags()).toEqual({ status: 'already_done' });
    expect((await flagsOf(a.userId, ex)).map((r) => r.prKind)).toEqual([null]);
  });

  it('answers busy while another run holds the lock, and records nothing', async () => {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(5170001)`);
      expect(await backfillPrFlags()).toEqual({ status: 'busy' });
    });
    expect(await db.select().from(appMeta).where(eq(appMeta.key, PR_BACKFILL_KEY))).toEqual([]);
  });
});
