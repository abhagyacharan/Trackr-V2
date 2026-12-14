import { randomInt, randomUUID } from 'node:crypto';
import { inArray, like, or } from 'drizzle-orm';
import { auth } from '@/server/auth/auth';
import { db } from '@/server/db';
import { rateLimit, user, verification } from '@/server/db/schema';

/** Helpers for integration tests that drive Better Auth through its real HTTP handler. */

export const appUrl = () => (process.env.BETTER_AUTH_URL ?? '').replace(/\/$/, '');

/** A fresh client address, so rate limits from one test never touch another. */
export const newIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export const newEmail = () => `wp2-${randomUUID()}@example.com`;

type Call = {
  method?: 'GET' | 'POST';
  body?: unknown;
  cookie?: string;
  ip: string;
};

/** A request to /api/auth<path> (or a full URL), as a browser on `ip` would send it. */
export function authFetch(pathOrUrl: string, { method = 'POST', body, cookie, ip }: Call) {
  const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${appUrl()}/api/auth${pathOrUrl}`;
  const headers = new Headers({ origin: appUrl(), 'x-forwarded-for': ip });
  if (body !== undefined) headers.set('content-type', 'application/json');
  if (cookie) headers.set('cookie', cookie);
  return auth.handler(
    new Request(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    }),
  );
}

/** The cookies a response sets, as a Cookie header (expired ones left out). */
export function cookiesFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .filter((c) => !/max-age=0/i.test(c))
    .map((c) => c.split(';')[0])
    .join('; ');
}

export const withCookie = (cookie: string, extra: string) =>
  [cookie, extra].filter(Boolean).join('; ');

export async function signUp(opts: {
  email: string;
  password?: string;
  ip: string;
  tz?: string;
}): Promise<{ res: Response; cookie: string; userId: string | undefined }> {
  const res = await authFetch('/sign-up/email', {
    ip: opts.ip,
    cookie: opts.tz === undefined ? undefined : `trackr_tz=${opts.tz}`,
    body: { email: opts.email, password: opts.password ?? 'liftheavy2026', name: 'Test Lifter' },
  });
  const json = (await res.clone().json()) as { user?: { id?: string } };
  return { res, cookie: cookiesFrom(res), userId: json.user?.id };
}

export async function getSession(cookie: string, ip: string) {
  const res = await authFetch('/get-session', { method: 'GET', cookie, ip });
  return (await res.json()) as { user: { id: string; emailVerified: boolean } } | null;
}

/** Deletes the users (sessions, accounts, profiles cascade), their tokens and the rate-limit rows. */
export async function cleanup(userIds: string[], ips: string[]) {
  if (userIds.length) {
    await db.delete(verification).where(inArray(verification.value, userIds));
    await db.delete(user).where(inArray(user.id, userIds));
  }
  if (ips.length) {
    await db.delete(rateLimit).where(or(...ips.map((ip) => like(rateLimit.key, `${ip}|%`))));
  }
}
