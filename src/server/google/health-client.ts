import { z } from 'zod';
import { ROLLUP_TYPES, type RollupType } from '@/modules/activity/schema';
import { env, googleUrls } from '../env';

// HTTP to Google (token endpoint and Health API v4) for src/server/google/ only. Errors carry
// a short code, never a response body, a token or an email (CLAUDE.md: sensitive data).

export type GoogleErrorCode =
  /** The refresh token is dead (expired or revoked): the connection is expired. */
  | 'invalid_grant'
  /** HTTP 429. */
  | 'rate_limited'
  /** HTTP 5xx. */
  | 'google_5xx'
  /** Another 4xx we did not expect. */
  | 'google_4xx'
  /** HTTP 401 from the Health API (the access token was refused). */
  | 'unauthorized'
  /** 400 FAILED_PRECONDITION, reason ACCOUNT_NOT_LINKED: no Fitbit / Google Health data. */
  | 'no_fitbit'
  /** A response that does not have the expected shape. */
  | 'parse'
  /** No response (DNS, connection, timeout). */
  | 'network';

export class GoogleError extends Error {
  constructor(public readonly code: GoogleErrorCode) {
    super(`Google request failed: ${code}`);
    this.name = 'GoogleError';
  }

  static fromStatus(status: number): GoogleError {
    if (status === 429) return new GoogleError('rate_limited');
    if (status >= 500) return new GoogleError('google_5xx');
    if (status === 401) return new GoogleError('unauthorized');
    return new GoogleError('google_4xx');
  }
}

/** Errors worth retrying later (keep the data, back off). */
export const isTransient = (code: GoogleErrorCode) =>
  code === 'rate_limited' || code === 'google_5xx' || code === 'network' || code === 'parse';

const TIMEOUT_MS = 15_000;

/** fetch with a timeout; a request that gets no response throws GoogleError('network'). */
export async function googleFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new GoogleError('network');
  }
}

const api = () => `${googleUrls(env).healthApi}/v4`;

const NotLinked = z.object({
  error: z.object({
    details: z.array(z.looseObject({ reason: z.string().optional() })).optional(),
  }),
});

async function healthError(res: Response): Promise<GoogleError> {
  if (res.status === 400) {
    const body = NotLinked.safeParse(await res.json().catch(() => null));
    if (body.success && body.data.error.details?.some((d) => d.reason === 'ACCOUNT_NOT_LINKED')) {
      return new GoogleError('no_fitbit');
    }
  }
  return GoogleError.fromStatus(res.status);
}

const Identity = z.looseObject({ healthUserId: z.string().min(1) });

/** GET /users/me/identity → the account's healthUserId (stable per Google account). */
export async function getIdentity(accessToken: string): Promise<{ healthUserId: string }> {
  const res = await googleFetch(`${api()}/users/me/identity`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw await healthError(res);
  const parsed = Identity.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new GoogleError('parse');
  return { healthUserId: parsed.data.healthUserId };
}

const civil = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
};

/**
 * POST /users/me/dataTypes/{type}/dataPoints:dailyRollUp for the civil days `start` to
 * `endExclusive` (YYYY-MM-DD), one point per day. Returns the raw JSON for parseRollups.
 */
export async function dailyRollUp(
  accessToken: string,
  type: RollupType,
  start: string,
  endExclusive: string,
): Promise<unknown> {
  if (!ROLLUP_TYPES.includes(type)) throw new Error(`dailyRollUp: unknown type ${type}`);
  const res = await googleFetch(`${api()}/users/me/dataTypes/${type}/dataPoints:dailyRollUp`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      range: { start: { date: civil(start) }, end: { date: civil(endExclusive) } },
      windowSizeDays: 1,
    }),
  });
  if (!res.ok) throw await healthError(res);
  const json: unknown = await res.json().catch(() => undefined);
  if (json === undefined) throw new GoogleError('parse');
  return json;
}
