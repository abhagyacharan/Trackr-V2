import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { HEART_SCOPE, SLEEP_SCOPE } from '@/modules/activity/scopes';
import { env, googleUrls } from '../env';
import { GoogleError, googleFetch } from './health-client';

// Our own OAuth code flow with PKCE for the Google Health API (decisions 2026-12-13; spec
// m3-activity §2). Not Better Auth. Tokens returned here go straight to token-cipher and never
// leave src/server/google/; nothing here logs a token, a code or a response body.

/** The required activity scope: without it the callback answers ?error=scope. */
export const HEALTH_SCOPE =
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';

/**
 * Every scope connect asks for (spec m6-sleep-heart §1; a further scope is a decision): activity
 * (required), sleep and health metrics (optional: the person may untick them at Google).
 */
export const CONNECT_SCOPES = [HEALTH_SCOPE, SLEEP_SCOPE, HEART_SCOPE] as const;

/** The cookie holding state + PKCE verifier between /api/google/connect and the callback. */
export const OAUTH_COOKIE = 'trackr_google_oauth';
const COOKIE_PATH = '/api/google';
const COOKIE_MAX_AGE_S = 600;

const appUrl = () => env.BETTER_AUTH_URL.replace(/\/+$/, '');

/** `${BETTER_AUTH_URL}/api/google/callback`, registered on the Health OAuth client. */
export const redirectUri = () => `${appUrl()}/api/google/callback`;

const isHttps = () => new URL(env.BETTER_AUTH_URL).protocol === 'https:';

export type OAuthPending = { state: string; verifier: string; userId: string };

/** The consent URL and the cookie value for one connect attempt by `userId`. */
export function createAuthRequest(userId: string): { url: string; pending: OAuthPending } {
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url'); // 64 chars, within RFC 7636's 43–128
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const url = new URL(`${googleUrls(env).oauth}/o/oauth2/v2/auth`);
  const params: Record<string, string> = {
    client_id: env.GOOGLE_HEALTH_CLIENT_ID ?? '',
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: CONNECT_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return { url: url.toString(), pending: { state, verifier, userId } };
}

const cookieAttrs = (maxAge: number) =>
  [`Path=${COOKIE_PATH}`, `Max-Age=${maxAge}`, 'HttpOnly', 'SameSite=Lax']
    .concat(isHttps() ? ['Secure'] : [])
    .join('; ');

/** Set-Cookie for the pending attempt (10 min, httpOnly, Lax, Secure on https, /api/google). */
export function pendingCookie(p: OAuthPending): string {
  const value = Buffer.from(JSON.stringify([p.state, p.verifier, p.userId])).toString('base64url');
  return `${OAUTH_COOKIE}=${value}; ${cookieAttrs(COOKIE_MAX_AGE_S)}`;
}

/** Set-Cookie that clears the pending attempt. */
export function clearPendingCookie(): string {
  return `${OAUTH_COOKIE}=; ${cookieAttrs(0)}`;
}

const Pending = z.tuple([z.string().min(1), z.string().min(43).max(128), z.string().min(1)]);

/** The pending attempt from the request's Cookie header, or null. */
export function readPendingCookie(request: Request): OAuthPending | null {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name !== OAUTH_COOKIE) continue;
    try {
      const parsed = Pending.safeParse(
        JSON.parse(Buffer.from(rest.join('='), 'base64url').toString('utf8')),
      );
      if (!parsed.success) return null;
      const [state, verifier, userId] = parsed.data;
      return { state, verifier, userId };
    } catch {
      return null;
    }
  }
  return null;
}

/** Constant-time comparison of two state strings. */
export function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const TokenResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.coerce.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  refresh_token_expires_in: z.coerce.number().int().positive().optional(),
  scope: z.string().optional(),
  token_type: z.string().optional(),
});

export type Tokens = {
  accessToken: string;
  accessExpiresAt: Date;
  /** Only when Google sent one (always on the code exchange with prompt=consent). */
  refreshToken: string | null;
  /** now + refresh_token_expires_in when Google sent it, else null. */
  refreshExpiresAt: Date | null;
  /** Granted scopes, space-separated (empty when Google left it out). */
  scope: string;
};

function toTokens(json: unknown, now: Date): Tokens {
  const parsed = TokenResponse.safeParse(json);
  if (!parsed.success) throw new GoogleError('parse');
  const t = parsed.data;
  return {
    accessToken: t.access_token,
    accessExpiresAt: new Date(now.getTime() + t.expires_in * 1000),
    refreshToken: t.refresh_token ?? null,
    refreshExpiresAt:
      t.refresh_token_expires_in == null
        ? null
        : new Date(now.getTime() + t.refresh_token_expires_in * 1000),
    scope: t.scope ?? '',
  };
}

async function tokenRequest(form: Record<string, string>, now: Date): Promise<Tokens> {
  const res = await googleFetch(`${googleUrls(env).token}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_HEALTH_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_HEALTH_CLIENT_SECRET ?? '',
      ...form,
    }),
  });
  const json: unknown = await res.json().catch(() => null);
  if (res.ok) return toTokens(json, now);
  if (res.status === 400 && (json as { error?: unknown } | null)?.error === 'invalid_grant') {
    throw new GoogleError('invalid_grant');
  }
  throw GoogleError.fromStatus(res.status);
}

/** Exchanges the consent code (with the PKCE verifier) for tokens. */
export function exchangeCode(code: string, verifier: string, now = new Date()): Promise<Tokens> {
  return tokenRequest(
    {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri(),
    },
    now,
  );
}

/** A new access token for the refresh token; throws GoogleError('invalid_grant') when it is dead. */
export function refreshAccessToken(refreshToken: string, now = new Date()): Promise<Tokens> {
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }, now);
}

/** True when every scope in `required` is in the space-separated `granted`. */
export function hasScope(granted: string, required = HEALTH_SCOPE): boolean {
  return granted.split(/\s+/).includes(required);
}

/**
 * Revokes the grant behind `token` at Google (best effort: never throws). Revoking either token
 * ends the whole grant. Failures are logged by name only.
 */
export async function revokeToken(token: string): Promise<boolean> {
  try {
    const res = await googleFetch(`${googleUrls(env).token}/revoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
    });
    if (!res.ok) console.warn(`[google] revoke answered ${res.status}`);
    return res.ok;
  } catch (err) {
    console.warn('[google] revoke failed:', err instanceof Error ? err.name : 'unknown error');
    return false;
  }
}
