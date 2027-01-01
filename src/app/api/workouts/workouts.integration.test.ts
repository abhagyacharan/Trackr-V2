import { afterAll, describe, expect, it } from 'vitest';
import type { WorkoutPage, WorkoutSummary } from '@/modules/workouts/types';
import { appUrl, cleanup, newIp } from '../../../../tests/setup/auth-kit';
import { m, makeUser, sync, type TestUser } from '../../../../tests/setup/lift-kit';
import { GET as listGET } from './route';
import { GET as summaryGET } from './[id]/route';

const userIds: string[] = [];
const ips: string[] = [];
afterAll(() => cleanup(userIds, ips));

const user = () => makeUser(ips, userIds);

type Body<T> = { ok: boolean; data?: T; error?: string };

function headers(u: TestUser | null) {
  const h = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (u) h.set('cookie', u.cookie);
  return h;
}

async function list(u: TestUser | null, query = '') {
  const res = await listGET(
    new Request(`${appUrl()}/api/workouts${query}`, { headers: headers(u) }),
  );
  return { res, body: (await res.json()) as Body<WorkoutPage> };
}

async function summary(u: TestUser | null, id: string) {
  const res = await summaryGET(
    new Request(`${appUrl()}/api/workouts/${encodeURIComponent(id)}`, { headers: headers(u) }),
    { params: Promise.resolve({ id }) },
  );
  return { res, body: (await res.json()) as Body<WorkoutSummary> };
}

/** `n` finished walks, an hour apart, the last one a day ago. */
const walks = (n: number) => {
  const last = Date.now() - 86_400_000;
  return Array.from({ length: n }, (_, i) =>
    m.workout({
      kind: 'walking',
      startedAt: new Date(last - i * 3_600_000).toISOString(),
      endedAt: new Date(last - i * 3_600_000 + 1_800_000).toISOString(),
    }),
  );
};

describe('GET /api/workouts', () => {
  it('answers 401 JSON when signed out', async () => {
    const { res, body } = await list(null);
    expect(res.status).toBe(401);
    expect(body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('answers 400 for a bad cursor', async () => {
    const u = await user();
    for (const q of ['?before=', '?before=yesterday', '?before=2026-12-20', '?before=1_2']) {
      const { res, body } = await list(u, q);
      expect(res.status, q).toBe(400);
      expect(body, q).toEqual({ ok: false, error: 'invalid' });
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('pages the signed-in user’s workouts with `next`, not cached', async () => {
    const a = await user();
    const b = await user();
    const mine = walks(22);
    await sync(a, mine);

    const first = await list(a);
    expect(first.res.status).toBe(200);
    expect(first.res.headers.get('cache-control')).toBe('no-store');
    const { items, next } = first.body.data!;
    expect(items.map((w) => w.id)).toEqual(mine.slice(0, 20).map((w) => w.workout.id));
    expect(items[0]).toMatchObject({ title: 'Walking', activeMs: 1_800_000, sets: 0, totalG: 0 });

    const second = (await list(a, `?before=${encodeURIComponent(next!)}`)).body.data!;
    expect(second.items.map((w) => w.id)).toEqual(mine.slice(20).map((w) => w.workout.id));
    expect(second.next).toBeNull();

    expect((await list(b)).body.data).toEqual({ items: [], next: null });
  });
});

describe('GET /api/workouts/[id]', () => {
  it('answers 401 JSON when signed out', async () => {
    const { res, body } = await summary(null, crypto.randomUUID());
    expect(res.status).toBe(401);
    expect(body).toEqual({ ok: false, error: 'unauthenticated' });
  });

  it('answers the same 404 for missing, malformed and not-owned ids', async () => {
    const a = await user();
    const b = await user();
    const [w] = walks(1);
    await sync(a, [w]);
    for (const id of [w.workout.id, crypto.randomUUID(), 'not-a-uuid']) {
      const { res, body } = await summary(b, id);
      expect(res.status, id).toBe(404);
      expect(body, id).toEqual({ ok: false, error: 'not_found' });
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    const mine = await summary(a, w.workout.id);
    expect(mine.res.status).toBe(200);
    expect(mine.res.headers.get('cache-control')).toBe('no-store');
    expect(mine.body.data!.workout.id).toBe(w.workout.id);
  });

  it('limits a user to 60 requests a minute', async () => {
    const u = await user();
    const id = crypto.randomUUID();
    for (let i = 0; i < 60; i++) expect((await summary(u, id)).res.status).toBe(404);
    const { res, body } = await summary(u, id);
    expect(res.status).toBe(429);
    expect(body.error).toBe('rate_limited');
    expect(res.headers.get('retry-after')).toBeTruthy();
  });
});
