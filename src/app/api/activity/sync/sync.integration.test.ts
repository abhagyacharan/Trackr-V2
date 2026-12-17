import { afterAll, describe, expect, it } from 'vitest';
import type { ActivitySyncResult } from '@/modules/activity/types';
import {
  captureConsole,
  connectFlow,
  fakeRowCount,
  SECRET_PATTERNS,
  withFakeGoogle,
} from '../../../../../tests/fake-google/kit';

// POST /api/activity/sync against the fake Google (spec m3-activity §2, frozen contracts).
const { fake, stop } = await withFakeGoogle();
const logs = captureConsole();

const { eq } = await import('drizzle-orm');
const { db } = await import('@/server/db');
const { activityDay, googleConnection, healthDay } = await import('@/server/db/schema');
const { appUrl, cleanup, newIp } = await import('../../../../../tests/setup/auth-kit');
const { makeUser } = await import('../../../../../tests/setup/lift-kit');
const { POST } = await import('./route');
const { claimDue } = await import('@/server/jobs/tick');

const userIds: string[] = [];
const ips: string[] = [];
afterAll(async () => {
  logs.restore();
  await cleanup(userIds, ips);
  await stop();
});

type Body = { ok: boolean; data?: ActivitySyncResult; error?: string };
type Who = { cookie: string; ip: string } | null;

async function post(u: Who, origin: string | null = appUrl()) {
  const headers = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (origin) headers.set('origin', origin);
  if (u) headers.set('cookie', u.cookie);
  const res = await POST(new Request(`${appUrl()}/api/activity/sync`, { method: 'POST', headers }));
  return { res, body: (await res.json()) as Body };
}

const rollups = () => fake.calls.filter((c) => c.type).length;
const daysOf = (userId: string) =>
  db.select().from(activityDay).where(eq(activityDay.userId, userId));
const healthOf = (userId: string) =>
  db.select().from(healthDay).where(eq(healthDay.userId, userId));
const healthReads = () => fake.calls.filter((c) => c.dataType).length;

describe('POST /api/activity/sync', () => {
  it('refuses a signed-out caller (401) and another origin (403)', async () => {
    expect((await post(null)).res.status).toBe(401);
    const u = await makeUser(ips, userIds);
    const cross = await post(u, 'https://evil.example');
    expect(cross.res.status).toBe(403);
    expect((await post(u, null)).res.status).toBe(403);
  });

  it('answers 404 when the user has no connection', async () => {
    const u = await makeUser(ips, userIds);
    const { res, body } = await post(u);
    expect(res.status).toBe(404);
    expect(body).toEqual({ ok: false, error: 'not_found' });
  });

  it('runs the sync, then within 5 minutes answers the last result without calling Google', async () => {
    const u = await makeUser(ips, userIds);
    expect((await connectFlow(u)).location).toBe('/activity?connected=1');
    // A tick right after the callback leaves the row to this POST (no first-sync race).
    expect(await claimDue(1000)).not.toContain(u.userId);

    const before = rollups();
    const first = await post(u);
    expect(first.res.status).toBe(200);
    expect(first.res.headers.get('cache-control')).toBe('no-store');
    expect(first.body.ok).toBe(true);
    expect(first.body.data).toMatchObject({ status: 'active', error: null });
    expect(first.body.data!.lastSyncedAt).not.toBeNull();
    expect(rollups() - before).toBe(12);
    expect((await daysOf(u.userId)).length).toBe(fakeRowCount());
    // Sleep and heart came with it (spec m6-sleep-heart §3).
    expect((await healthOf(u.userId)).length).toBeGreaterThan(0);

    const after = rollups();
    const second = await post(u);
    expect(second.body).toEqual(first.body);
    expect(rollups()).toBe(after);

    // Five minutes on (the claim has run out): it syncs again (yesterday and today).
    await db
      .update(googleConnection)
      .set({ claimedUntil: new Date(Date.now() - 1000) })
      .where(eq(googleConnection.userId, u.userId));
    const third = await post(u);
    expect(third.body.ok).toBe(true);
    expect(rollups() - after).toBe(4);
  });

  it('user B’s session cannot sync user A’s connection', async () => {
    const a = await makeUser(ips, userIds);
    const b = await makeUser(ips, userIds);
    expect((await connectFlow(a)).location).toBe('/activity?connected=1');
    const before = rollups();
    const beforeHealth = healthReads();
    const { res } = await post(b);
    expect(res.status).toBe(404);
    expect(rollups()).toBe(before);
    expect(healthReads()).toBe(beforeHealth);
    const [rowA] = await db
      .select()
      .from(googleConnection)
      .where(eq(googleConnection.userId, a.userId));
    expect(rowA.lastSyncedAt).toBeNull();
    expect(rowA.claimedUntil).toBeNull();
    expect(await daysOf(b.userId)).toEqual([]);
    expect(await healthOf(a.userId)).toEqual([]);
    expect(await healthOf(b.userId)).toEqual([]);
  });

  it('never logs a token, a code or an email', () => {
    expect(logs.lines.some((l) => l.startsWith('[env]'))).toBe(true);
    expect(logs.lines.filter((l) => SECRET_PATTERNS.some((p) => p.test(l)))).toEqual([]);
  });
});
