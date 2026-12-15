import { randomUUID } from 'node:crypto';
import { GET as todayGET } from '@/app/api/today/route';
import { POST as syncPOST } from '@/app/api/sync/route';
import { nameKey } from '@/modules/exercises/catalog';
import type { Mutation, SyncResponse } from '@/modules/sync/schema';
import type { TodayBootstrap } from '@/modules/today/types';
import { db } from '@/server/db';
import { exercise, habit, habitTick, splitDay, splitDayExercise } from '@/server/db/schema';
import { appUrl, newEmail, newIp, signUp } from './auth-kit';
import { uuidv7 } from './uuidv7';

/** Helpers for integration tests of /api/today and /api/sync, through the real route handlers. */

export type TestUser = { userId: string; cookie: string; ip: string };

export async function makeUser(ips: string[], userIds: string[]): Promise<TestUser> {
  const ip = newIp();
  ips.push(ip);
  const { userId, cookie } = await signUp({ email: newEmail(), ip });
  if (!userId) throw new Error('sign-up failed');
  userIds.push(userId);
  return { userId, cookie, ip };
}

/** An exercise row made the way the server makes them (any UUID). */
export async function addExercise(
  userId: string,
  name: string,
  opts: { kind?: 'weights' | 'bodyweight'; archived?: boolean } = {},
): Promise<string> {
  const id = randomUUID();
  await db.insert(exercise).values({
    id,
    userId,
    name,
    nameKey: nameKey(name),
    kind: opts.kind ?? 'weights',
    archivedAt: opts.archived ? new Date() : null,
  });
  return id;
}

/** A habit row made the way createHabit makes them (any UUID). Returns its id. */
export async function addHabit(
  userId: string,
  name: string,
  opts: { position?: number; archived?: boolean } = {},
): Promise<string> {
  const id = randomUUID();
  await db.insert(habit).values({
    id,
    userId,
    name,
    position: opts.position ?? 0,
    archivedAt: opts.archived ? new Date() : null,
  });
  return id;
}

/** Tick rows written directly (dates the sync range would refuse are fine here). */
export async function addTicks(userId: string, habitId: string, dates: string[]): Promise<void> {
  if (dates.length === 0) return;
  await db.insert(habitTick).values(dates.map((date) => ({ habitId, userId, date })));
}

/** Split days in order, each with its exercise ids. Returns the day ids. */
export async function addSplit(
  userId: string,
  days: { name: string; isRest?: boolean; exerciseIds?: string[] }[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const [position, d] of days.entries()) {
    const id = randomUUID();
    ids.push(id);
    await db.insert(splitDay).values({ id, userId, position, name: d.name, isRest: !!d.isRest });
    for (const [i, exerciseId] of (d.exerciseIds ?? []).entries()) {
      await db.insert(splitDayExercise).values({ splitDayId: id, exerciseId, userId, position: i });
    }
  }
  return ids;
}

export async function getToday(
  u: Pick<TestUser, 'cookie' | 'ip'> | null,
  date: string,
): Promise<{ status: number; body: { ok: boolean; data?: TodayBootstrap; error?: string } }> {
  const headers = new Headers({ 'x-forwarded-for': u?.ip ?? newIp() });
  if (u) headers.set('cookie', u.cookie);
  const res = await todayGET(
    new Request(`${appUrl()}/api/today?date=${encodeURIComponent(date)}`, { headers }),
  );
  return { status: res.status, body: await res.json() };
}

export async function postSync(
  u: Pick<TestUser, 'cookie' | 'ip'> | null,
  body: unknown,
  opts: { origin?: string | null } = {},
): Promise<{ status: number; body: { ok: boolean; data?: SyncResponse; error?: string } }> {
  const headers = new Headers({
    'content-type': 'application/json',
    'x-forwarded-for': u?.ip ?? newIp(),
  });
  const origin = opts.origin === undefined ? appUrl() : opts.origin;
  if (origin) headers.set('origin', origin);
  if (u) headers.set('cookie', u.cookie);
  const res = await syncPOST(
    new Request(`${appUrl()}/api/sync`, { method: 'POST', headers, body: JSON.stringify(body) }),
  );
  return { status: res.status, body: await res.json() };
}

/** POSTs the mutations and returns the SyncResponse (throws unless 200). */
export async function sync(u: TestUser, mutations: unknown[]): Promise<SyncResponse> {
  const res = await postSync(u, { mutations });
  if (res.status !== 200 || !res.body.data) throw new Error(`sync ${res.status}`);
  return res.body.data;
}

let clock = Date.parse('2026-01-01T00:00:00Z');
const tick = () => new Date((clock += 1000)).toISOString();

export const m = {
  upsert: (
    set: { exerciseId: string; date: string; weightG: number; reps: number } & {
      id?: string;
      loggedAt?: string;
    },
  ): Extract<Mutation, { type: 'set.upsert' }> => ({
    mid: uuidv7(),
    type: 'set.upsert',
    set: { id: set.id ?? uuidv7(), loggedAt: set.loggedAt ?? tick(), ...set },
  }),
  del: (id: string): Extract<Mutation, { type: 'set.delete' }> => ({
    mid: uuidv7(),
    type: 'set.delete',
    id,
  }),
  choose: (date: string, splitDayId: string | null): Extract<Mutation, { type: 'day.choose' }> => ({
    mid: uuidv7(),
    type: 'day.choose',
    date,
    splitDayId,
  }),
  adopt: (catalogKey: string, id = uuidv7()): Extract<Mutation, { type: 'exercise.adopt' }> => ({
    mid: uuidv7(),
    type: 'exercise.adopt',
    id,
    catalogKey,
  }),
  tick: (
    habitId: string,
    date: string,
    done = true,
  ): Extract<Mutation, { type: 'habit.tick' }> => ({
    mid: uuidv7(),
    type: 'habit.tick',
    habitId,
    date,
    done,
  }),
};
