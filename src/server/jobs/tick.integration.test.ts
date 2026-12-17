import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  captureConsole,
  connectFlow,
  fakeRowCount,
  withFakeGoogle,
} from '../../../tests/fake-google/kit';

// The job tick (spec m3-activity §2): claims with one conditional UPDATE, syncs each.
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { eq, inArray } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection } = await import('@/server/db/schema');
const { claimDue, runTick, startJobs, stopJobs } = await import('./tick');
const { cleanup } = await import('../../../tests/setup/auth-kit');
const { makeUser } = await import('../../../tests/setup/lift-kit');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  stopJobs();
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});

const past = () => new Date(Date.now() - 60_000);

/** A connection row written directly (tokens are not real; enough for claiming). */
async function rowFor(set: Partial<typeof googleConnection.$inferInsert> = {}) {
  const u = await makeUser(ips, userIds);
  await db.insert(googleConnection).values({
    userId: u.userId,
    healthUserId: `h-${u.userId}`,
    scopes: 'x',
    refreshTokenEnc: Buffer.from('r'),
    accessTokenEnc: Buffer.from('a'),
    accessExpiresAt: new Date(),
    nextSyncAt: past(),
    ...set,
  });
  return u.userId;
}

describe('claimDue', () => {
  it('two concurrent ticks never claim the same row', async () => {
    await claimDue(1000); // nothing left over from other tests
    const mine = await Promise.all(Array.from({ length: 8 }, () => rowFor()));
    for (let round = 0; round < 5; round++) {
      await db
        .update(googleConnection)
        .set({ claimedUntil: null })
        .where(inArray(googleConnection.userId, mine));
      const [a, b] = await Promise.all([claimDue(5), claimDue(5)]);
      expect(a.filter((id) => b.includes(id))).toEqual([]);
      expect([...a, ...b].sort()).toEqual([...mine].sort());
    }
    const claimedMine = mine;

    // A held row is not claimed again until claimed_until passes.
    const rows = await db
      .select({ userId: googleConnection.userId, claimedUntil: googleConnection.claimedUntil })
      .from(googleConnection)
      .where(inArray(googleConnection.userId, claimedMine));
    for (const r of rows) {
      expect(r.claimedUntil!.getTime()).toBeGreaterThan(Date.now() + 4 * 60_000);
    }
    const again = await claimDue(100);
    expect(again.filter((id) => claimedMine.includes(id))).toEqual([]);
  });

  it('claims only active rows that are due and not held', async () => {
    const due = await rowFor();
    const later = await rowFor({ nextSyncAt: new Date(Date.now() + 3_600_000) });
    const expired = await rowFor({ status: 'expired' });
    const errored = await rowFor({ status: 'error' });
    const held = await rowFor({ claimedUntil: new Date(Date.now() + 60_000) });
    const stale = await rowFor({ claimedUntil: past() });
    const claimed = await claimDue(100);
    expect(claimed).toContain(due);
    expect(claimed).toContain(stale);
    for (const id of [later, expired, errored, held]) expect(claimed).not.toContain(id);
  });

  it('claims at most 10 by default', async () => {
    await Promise.all(Array.from({ length: 12 }, () => rowFor()));
    expect((await claimDue()).length).toBe(10);
    await claimDue(100); // clear the rest for the next test
  });
});

describe('runTick', () => {
  it('syncs every claimed user; one failure does not stop the others', async () => {
    await claimDue(1000); // nothing left over from other tests
    const ids = await Promise.all(Array.from({ length: 3 }, () => rowFor()));
    const seen: string[] = [];
    const sync = vi.fn(async (userId: string) => {
      seen.push(userId);
      if (userId === ids[0]) throw new Error('boom');
      return { status: 'active' as const, lastSyncedAt: null, error: null };
    });
    const r = await runTick({ sync });
    expect(seen.sort()).toEqual([...ids].sort());
    expect(r).toEqual({ claimed: 3, failed: 1 });
    expect(logs.lines.some((l) => l.startsWith('[jobs] fitbit.sync failed: Error'))).toBe(true);
  });

  it('leaves a new connection to the browser for 5 minutes, then syncs it (fallback)', async () => {
    await claimDue(1000);
    const u = await makeUser(ips, userIds);
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    // Just connected: the ?connected=1 POST does the first sync, the tick does not claim it.
    expect(await claimDue(1000)).not.toContain(u.userId);
    expect(await runTick()).toEqual({ claimed: 0, failed: 0 });
    // The POST never came (tab closed): five minutes on, the tick takes it.
    await db
      .update(googleConnection)
      .set({ nextSyncAt: past() })
      .where(eq(googleConnection.userId, u.userId));
    const r = await runTick();
    expect(r).toEqual({ claimed: 1, failed: 0 });
    const days = await db.select().from(activityDay).where(eq(activityDay.userId, u.userId));
    expect(days.length).toBe(fakeRowCount());
    const [row] = await db
      .select()
      .from(googleConnection)
      .where(eq(googleConnection.userId, u.userId));
    expect(row.lastSyncedAt).not.toBeNull();
    expect(row.nextSyncAt.getTime()).toBeGreaterThan(Date.now());
    expect(fake.calls.filter((c) => c.type).length).toBeGreaterThanOrEqual(12);
  });
});

describe('startJobs', () => {
  it('starts one interval per process, never two', () => {
    expect(startJobs()).toBe(true);
    expect(startJobs()).toBe(false);
    stopJobs();
    expect(startJobs()).toBe(true);
    stopJobs();
  });
});
