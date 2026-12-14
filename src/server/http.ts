import { auth } from './auth/auth';
import { env } from './env';

// Helpers for the app's own JSON route handlers (/api/today, /api/sync).

/** The signed-in user's id from the request's session cookie, or null. */
export async function sessionUserId(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}

/** True when the request's Origin header is the app's own origin (BETTER_AUTH_URL). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(env.BETTER_AUTH_URL).origin;
  } catch {
    return false;
  }
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export const ok = <T>(data: T) => Response.json({ ok: true, data }, { headers: NO_STORE });

export const fail = (status: number, error: string, headers: Record<string, string> = {}) =>
  Response.json({ ok: false, error }, { status, headers: { ...NO_STORE, ...headers } });
