import { afterAll, describe, expect, it } from 'vitest';
import type { LiftDto, ProgressDto } from '@/modules/progress/types';
import { addDays, todayIn } from '@/modules/today/dates';
import { appUrl, cleanup, newIp } from '../../../../tests/setup/auth-kit';
import { addExercise, m, makeUser, sync, type TestUser } from '../../../../tests/setup/lift-kit';
import { GET as progressGET } from './route';
import { GET as liftGET } from './[exerciseId]/route';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);
const today = () => todayIn('UTC');

type Body<T> = { ok: boolean; data?: T; error?: string };

function headers(u: Pick<TestUser, 'cookie' | 'ip'> | null) {
  const h = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (u) h.set('cookie', u.cookie);
  return h;
}

async function getProgress(u: TestUser | null) {
  const res = await progressGET(new Request(`${appUrl()}/api/progress`, { headers: headers(u) }));
  return { res, body: (await res.json()) as Body<ProgressDto> };
}

async function getLift(u: TestUser | null, id: string, query = '') {
  const res = await liftGET(
    new Request(`${appUrl()}/api/progress/${encodeURIComponent(id)}${query}`, {
      headers: headers(u),
    }),
    { params: Promise.resolve({ exerciseId: id }) },
  );
  return { res, body: (await res.json()) as Body<LiftDto> };
}

describe('GET /api/progress', () => {
  it('answers 401 JSON when signed out', async () => {
    const { res, body } = await getProgress(null);
    expect(res.status).toBe(401);
    expect(body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('gives the signed-in user’s ProgressDto, not cached', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    await sync(u, [m.upsert({ exerciseId: bench, date: today(), weightG: 60_000, reps: 5 })]);
    const { res, body } = await getProgress(u);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.ok).toBe(true);
    expect(body.data!.lifts.map((l) => l.id)).toEqual([bench]);
    expect(body.data!.month.gymDays).toBe(1);
    expect(body.data!.recentCutoff).toBe(addDays(today(), -90));
  });

  it('never shows user B user A’s lifts', async () => {
    const a = await user();
    const b = await user();
    const bench = await addExercise(a.userId, 'Bench press');
    await sync(a, [m.upsert({ exerciseId: bench, date: today(), weightG: 60_000, reps: 5 })]);
    const { body } = await getProgress(b);
    expect(body.data!.lifts).toEqual([]);
    expect(body.data!.month).toEqual({ gymDays: 0, prs: 0 });
  });
});

describe('GET /api/progress/[exerciseId]', () => {
  it('answers 401 JSON when signed out', async () => {
    const { res, body } = await getLift(null, crypto.randomUUID());
    expect(res.status).toBe(401);
    expect(body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('answers 400 for a bad range or cursor', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    for (const q of ['?range=6m', '?range=', '?cursor=yesterday', '?cursor=2026-02-30']) {
      const { res, body } = await getLift(u, bench, q);
      expect(res.status, q).toBe(400);
      expect(body, q).toEqual({ ok: false, error: 'invalid' });
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('answers the same 404 for missing, malformed and not-owned ids', async () => {
    const a = await user();
    const b = await user();
    const bench = await addExercise(a.userId, 'Bench press');
    await sync(a, [m.upsert({ exerciseId: bench, date: today(), weightG: 60_000, reps: 5 })]);
    const answers = await Promise.all(
      [bench, crypto.randomUUID(), 'not-a-uuid'].map((id) => getLift(b, id)),
    );
    for (const { res, body } of answers) {
      expect(res.status).toBe(404);
      expect(body).toEqual({ ok: false, error: 'not_found' });
    }
    expect((await getLift(a, bench)).res.status).toBe(200);
  });

  it('defaults to 3m, takes a range and pages by cursor', async () => {
    const u = await user();
    const bench = await addExercise(u.userId, 'Bench press');
    const mutations = Array.from({ length: 22 }, (_, i) =>
      m.upsert({ exerciseId: bench, date: addDays(today(), -i * 7), weightG: 60_000, reps: 5 }),
    );
    expect((await sync(u, mutations)).rejected).toEqual([]);

    const first = await getLift(u, bench);
    expect(first.res.status).toBe(200);
    expect(first.res.headers.get('cache-control')).toBe('no-store');
    const d = first.body.data!;
    expect(d.range).toBe('3m');
    expect(d.points).toHaveLength(13); // weeks 0..12 are within the last 91 days
    expect(d.history).toHaveLength(20);
    expect(d.nextCursor).toBe(addDays(today(), -19 * 7));

    const all = (await getLift(u, bench, `?range=all&cursor=${d.nextCursor}`)).body.data!;
    expect(all.range).toBe('all');
    expect(all.points).toHaveLength(22);
    expect(all.history.map((h) => h.date)).toEqual([
      addDays(today(), -20 * 7),
      addDays(today(), -21 * 7),
    ]);
    expect(all.nextCursor).toBeNull();
  });
});
