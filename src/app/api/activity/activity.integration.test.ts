import { afterAll, describe, expect, it } from 'vitest';
import type { ActivityDto } from '@/modules/activity/types';
import { todayIn } from '@/modules/today/dates';
import { db } from '@/server/db';
import { googleConnection } from '@/server/db/schema';
import { HEART_SCOPE, SLEEP_SCOPE } from '@/modules/activity/scopes';
import { upsertActivityDays, upsertHealthDays } from '@/server/data/activity';
import { appUrl, cleanup, newIp } from '../../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync, type TestUser } from '../../../../tests/setup/lift-kit';
import { GET } from './route';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);
const today = () => todayIn('UTC');

type Body = { ok: boolean; data?: ActivityDto; error?: string };

async function getActivity(u: Pick<TestUser, 'cookie' | 'ip'> | null) {
  const headers = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (u) headers.set('cookie', u.cookie);
  const res = await GET(new Request(`${appUrl()}/api/activity`, { headers }));
  return { res, body: (await res.json()) as Body };
}

describe('GET /api/activity', () => {
  it('answers 401 JSON when signed out', async () => {
    const { res, body } = await getActivity(null);
    expect(res.status).toBe(401);
    expect(body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('gives the signed-in user’s ActivityDto, not cached, without tokens', async () => {
    const u = await user();
    await db.insert(googleConnection).values({
      userId: u.userId,
      healthUserId: 'health-1',
      scopes: `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly ${SLEEP_SCOPE}`,
      refreshTokenEnc: Buffer.from('secret-refresh-bytes'),
      accessTokenEnc: Buffer.from('secret-access-bytes'),
      accessExpiresAt: new Date(),
    });
    await upsertActivityDays(
      u.userId,
      { [today()]: { steps: 4200, activeMinutes: 0, caloriesKcal: 900, distanceM: 3100 } },
      new Date(),
    );
    await upsertHealthDays(
      u.userId,
      {
        [today()]: {
          sleepMin: 432,
          inBedMin: 462,
          deepMin: 78,
          lightMin: 231,
          remMin: 103,
          awakeMin: 41,
          sleepStart: '2026-01-01T23:10:00Z',
          sleepEnd: '2026-01-02T07:12:00Z',
        },
      },
      new Date(),
    );
    const bench = await addExercise(u.userId, 'Bench press');
    await sync(u, [m.upsert({ exerciseId: bench, date: today(), weightG: 60_000, reps: 5 })]);

    const { res, body } = await getActivity(u);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.ok).toBe(true);
    const d = body.data!;
    expect(d.today).toBe(today());
    expect(d.days).toHaveLength(30);
    expect(d.days.at(-1)).toEqual({
      date: today(),
      steps: 4200,
      activeMinutes: 0,
      caloriesKcal: 900,
      distanceM: 3100,
      sleepMin: 432,
      inBedMin: 462,
      deepMin: 78,
      lightMin: 231,
      remMin: 103,
      awakeMin: 41,
      sleepStart: '2026-01-01T23:10:00.000Z',
      sleepEnd: '2026-01-02T07:12:00.000Z',
      restingHr: null,
      hrvMs: null,
      gym: true,
      lifts: ['Bench press'],
    });
    expect(d.grants).toEqual({ sleep: true, heart: false });
    expect(d.avg7).toMatchObject({ sleepMin: 432, restingHr: null, hrvMs: null });
    expect(d.connection.status).toBe('active');
    expect(Object.keys(d.connection).sort()).toEqual([
      'accessEndsAt',
      'googleEmail',
      'grants',
      'lastError',
      'lastSyncedAt',
      'status',
      'syncedDays',
    ]);
    expect(JSON.stringify(body)).not.toMatch(/secret-|token|health-1/i);
  });

  it('never shows user B user A’s activity or connection', async () => {
    const a = await user();
    const b = await user();
    await db.insert(googleConnection).values({
      userId: a.userId,
      healthUserId: 'health-a',
      scopes: `x ${SLEEP_SCOPE} ${HEART_SCOPE}`,
      refreshTokenEnc: Buffer.from('r'),
      accessTokenEnc: Buffer.from('a'),
      accessExpiresAt: new Date(),
    });
    await upsertActivityDays(
      a.userId,
      { [today()]: { steps: 9000, activeMinutes: 30, caloriesKcal: 2500, distanceM: 7000 } },
      new Date(),
    );
    await upsertHealthDays(a.userId, { [today()]: { restingHr: 58, hrvMs: 42 } }, new Date());
    const { res, body } = await getActivity(b);
    expect(res.status).toBe(200);
    expect(body.data!.connection.status).toBe('none');
    expect(body.data!.connection.syncedDays.count).toBe(0);
    expect(body.data!.days.every((d) => d.steps == null && !d.gym)).toBe(true);
    expect(body.data!.days.every((d) => d.restingHr == null && d.hrvMs == null)).toBe(true);
    expect(body.data!.grants).toEqual({ sleep: false, heart: false });
    const own = (await getActivity(a)).body.data!;
    expect(own.days.at(-1)).toMatchObject({ steps: 9000, restingHr: 58, hrvMs: 42 });
    expect(own.grants).toEqual({ sleep: true, heart: true });
  });
});
