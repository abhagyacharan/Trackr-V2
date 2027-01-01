import { strFromU8, unzipSync } from 'fflate';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { googleConnection, profile } from '@/server/db/schema';
import type { ExportData } from '@/server/data/export';
import { appUrl, cleanup, newIp } from '../../../../tests/setup/auth-kit';
import { addExercise, makeUser, type TestUser } from '../../../../tests/setup/lift-kit';
import { GET } from './route';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);

function get(u: Pick<TestUser, 'cookie' | 'ip'> | null, query: string) {
  const headers = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (u) headers.set('cookie', u.cookie);
  return GET(new Request(`${appUrl()}/api/export${query}`, { headers }));
}

describe('GET /api/export', () => {
  it('answers 401 when signed out', async () => {
    const res = await get(null, '?format=json');
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('answers 400 for a missing or unknown format', async () => {
    const u = await user();
    for (const q of ['', '?format=xml', '?format=JSON', '?format=']) {
      const res = await get(u, q);
      expect(res.status, q).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: 'bad_format' });
    }
  });

  it('gives the JSON file named with today in the profile’s zone, never cached', async () => {
    const u = await user();
    // UTC+14: its date is ahead of UTC for most of the day.
    await db
      .update(profile)
      .set({ timeZone: 'Pacific/Kiritimati' })
      .where(eq(profile.userId, u.userId));
    const bench = await addExercise(u.userId, 'Bench press');
    const res = await get(u, '?format=json');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    const date = todayIn('Pacific/Kiritimati');
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="trackr-export-${date}.json"`,
    );
    const data = (await res.json()) as ExportData;
    expect(data.version).toBe(1);
    expect(data.exercises.map((e) => e.id)).toEqual([bench]);
    expect(data.profile?.timeZone).toBe('Pacific/Kiritimati');
  });

  it('gives the CSV zip, which opens', async () => {
    const u = await user();
    const res = await get(u, '?format=csv');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="trackr-export-${todayIn('UTC')}.zip"`,
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(res.headers.get('content-length')).toBe(String(bytes.byteLength));
    const files = unzipSync(bytes);
    expect(Object.keys(files)).toHaveLength(14);
    expect(files).toHaveProperty(['health_days.csv']);
    expect(files).toHaveProperty(['workouts.csv']);
    expect(files).toHaveProperty(['workout_heart.csv']);
    expect(strFromU8(files['account.csv']!)).toMatch(
      /^email,name,email_verified,image,methods,created_at\r\n/,
    );
  });

  it('gives each user only their own data', async () => {
    const a = await user();
    const b = await user();
    const theirs = await addExercise(a.userId, 'A only press');
    await db.insert(googleConnection).values({
      userId: a.userId,
      healthUserId: 'a-health',
      scopes: 's',
      refreshTokenEnc: Buffer.from('a-secret-refresh'),
      accessTokenEnc: Buffer.from('a-secret-access'),
      accessExpiresAt: new Date(),
    });
    for (const format of ['json', 'csv']) {
      const res = await get(b, `?format=${format}`);
      expect(res.status).toBe(200);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const text =
        format === 'json'
          ? strFromU8(bytes)
          : Object.values(unzipSync(bytes))
              .map((f) => strFromU8(f))
              .join('\n');
      expect(text).not.toContain(theirs);
      expect(text).not.toContain(a.userId);
      expect(text).not.toMatch(/A only press|secret|a-health/);
    }
    // A's own export has the connection, without its tokens.
    const mine = (await (await get(a, '?format=json')).json()) as ExportData;
    expect(mine.googleConnection?.status).toBe('active');
    expect(JSON.stringify(mine)).not.toMatch(/secret|a-health/);
  });

  it('allows 5 exports an hour per user; a bad format does not count', async () => {
    const u = await user();
    expect((await get(u, '?format=pdf')).status).toBe(400);
    for (let i = 0; i < 5; i++) {
      expect((await get(u, i % 2 ? '?format=csv' : '?format=json')).status).toBe(200);
    }
    const res = await get(u, '?format=json');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(3000);
    expect(await res.json()).toEqual({ ok: false, error: 'rate_limited' });
    // Another user has their own 5.
    expect((await get(await user(), '?format=json')).status).toBe(200);
  });
});
