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
  /**
   * HTTP 403 on a sleep or heart read that says the token lacks the scope (reason
   * MISSING_OAUTH_SCOPE or ACCESS_TOKEN_SCOPE_INSUFFICIENT, or WWW-Authenticate error="insufficient_scope"): the person
   * withdrew it. Only the M6 reads use this; activity calls keep google_4xx.
   */
  | 'permission_denied'
  /** Any other HTTP 403 on a sleep or heart read (e.g. SERVICE_DISABLED): the scope stays. */
  | 'forbidden'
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

// ---- M6: sleep, daily resting heart rate, daily HRV (spec m6-sleep-heart "What Google offers";
// reference read 2026-12-18: `dataPoints:reconcile` and `dataPoints` list are both GET with the
// query in the URL; daily types filter on `{filter_name}.date`, sleep on
// `sleep.interval.civil_end_time`, both with >= and <). Each read returns one `{ dataPoints }`
// response joined across pages, for the parsers in src/modules/activity/health.ts.

/** Sleep allows at most 25 points per page (list and reconcile). */
export const SLEEP_PAGE_SIZE = 25;
/** The most points Google sends per page for the other types. */
export const MAX_PAGE_SIZE = 10_000;
/** A loop guard: more pages than this for one window is not a response we trust. */
const MAX_PAGES = 50;
/**
 * The same for heart rate. 24 hours at one reading a second is 86,400 points: 9 full pages, or 60
 * if Google ever falls back to its default page of 1,440.
 */
const MAX_HEART_RATE_PAGES = 100;

const Page = z.looseObject({
  dataPoints: z.array(z.unknown()).optional(),
  nextPageToken: z.string().optional(),
});

/**
 * GET `path` with `query`, following nextPageToken; yields each page's `{ dataPoints }` as it
 * arrives. A 403 is GoogleError('permission_denied') when the scope is missing, else 'forbidden';
 * other failures map like the activity calls.
 */
async function* readPages(
  accessToken: string,
  path: string,
  query: Record<string, string>,
  maxPages = MAX_PAGES,
): AsyncGenerator<{ dataPoints: unknown[] }, void> {
  let pageToken = '';
  for (let page = 0; page < maxPages; page++) {
    const url = new URL(`${api()}/${path}`);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const res = await googleFetch(url.toString(), {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 403) {
      throw new GoogleError((await scopeInsufficient(res)) ? 'permission_denied' : 'forbidden');
    }
    if (!res.ok) throw await healthError(res);
    const parsed = Page.safeParse(await res.json().catch(() => null));
    if (!parsed.success) throw new GoogleError('parse');
    yield { dataPoints: parsed.data.dataPoints ?? [] };
    pageToken = parsed.data.nextPageToken ?? '';
    if (!pageToken) return;
  }
  throw new GoogleError('parse');
}

/** Every page of readPages joined into one `{ dataPoints }`. */
async function readAllPages(
  accessToken: string,
  path: string,
  query: Record<string, string>,
): Promise<{ dataPoints: unknown[] }> {
  const dataPoints: unknown[] = [];
  for await (const page of readPages(accessToken, path, query)) dataPoints.push(...page.dataPoints);
  return { dataPoints };
}

const ErrorReasons = z.object({
  error: z.object({
    details: z.array(z.looseObject({ reason: z.string().optional() })).optional(),
  }),
});

/** v4's error list names the first; the second is the usual one of Google's APIs. */
const SCOPE_REASONS = ['MISSING_OAUTH_SCOPE', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'];

/** Whether a 403 says the token lacks the scope (not any other refusal). */
async function scopeInsufficient(res: Response): Promise<boolean> {
  if (/error="?insufficient_scope"?/i.test(res.headers.get('www-authenticate') ?? '')) return true;
  const body = ErrorReasons.safeParse(await res.json().catch(() => null));
  return (
    body.success &&
    (body.data.error.details ?? []).some((d) => SCOPE_REASONS.includes(d.reason ?? ''))
  );
}

/** `{field} >= "start" AND {field} < "endExclusive"` (AIP-160, as Google's examples). */
const range = (field: string, start: string, endExclusive: string) =>
  `${field} >= "${start}" AND ${field} < "${endExclusive}"`;

/**
 * GET /users/me/dataTypes/sleep/dataPoints:reconcile?filter=sleep.interval.civil_end_time in
 * [start, endExclusive)&pageSize=25, every page: the sessions that end (local time) on those
 * days. → `{ dataPoints }` for parseSleep.
 */
export function readSleep(
  accessToken: string,
  start: string,
  endExclusive: string,
): Promise<{ dataPoints: unknown[] }> {
  return readAllPages(accessToken, 'users/me/dataTypes/sleep/dataPoints:reconcile', {
    filter: range('sleep.interval.civil_end_time', start, endExclusive),
    pageSize: String(SLEEP_PAGE_SIZE),
  });
}

/**
 * GET /users/me/dataTypes/daily-resting-heart-rate/dataPoints?filter=daily_resting_heart_rate.date
 * in [start, endExclusive), every page. → `{ dataPoints }` for parseRestingHr.
 */
export function readRestingHr(
  accessToken: string,
  start: string,
  endExclusive: string,
): Promise<{ dataPoints: unknown[] }> {
  return readAllPages(accessToken, 'users/me/dataTypes/daily-resting-heart-rate/dataPoints', {
    filter: range('daily_resting_heart_rate.date', start, endExclusive),
  });
}

/**
 * GET /users/me/dataTypes/daily-heart-rate-variability/dataPoints?filter=
 * daily_heart_rate_variability.date in [start, endExclusive), every page. → `{ dataPoints }` for
 * parseHrv.
 */
export function readHrv(
  accessToken: string,
  start: string,
  endExclusive: string,
): Promise<{ dataPoints: unknown[] }> {
  return readAllPages(accessToken, 'users/me/dataTypes/daily-heart-rate-variability/dataPoints', {
    filter: range('daily_heart_rate_variability.date', start, endExclusive),
  });
}

// ---- M8: heart rate and active calories during a workout (spec m8-workouts "wp3"; reference read
// 2027-01-01: developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints).

/**
 * GET /users/me/dataTypes/heart-rate/dataPoints:reconcile?filter=heart_rate.sample_time
 * .physical_time in [startIso, endIso)&pageSize=10000: one `{ dataPoints }` per page for
 * parseHeartRate, so a long workout is never held whole. Reconcile, not list: list returns every
 * source, so two devices would give every moment twice. Needs the heart scope.
 */
export function readHeartRate(
  accessToken: string,
  startIso: string,
  endIso: string,
): AsyncGenerator<{ dataPoints: unknown[] }, void> {
  return readPages(
    accessToken,
    'users/me/dataTypes/heart-rate/dataPoints:reconcile',
    {
      filter: range('heart_rate.sample_time.physical_time', startIso, endIso),
      pageSize: String(MAX_PAGE_SIZE),
    },
    MAX_HEART_RATE_PAGES,
  );
}

/**
 * POST /users/me/dataTypes/active-energy-burned/dataPoints:rollUp for [startIso, endIso) as one
 * window. → the raw JSON for parseActiveCalories. Needs the activity scope only. This type and not
 * total-calories: Google's guide names it for a workout, and total-calories fills gaps with an
 * estimate from the resting rate, so it answers a number even when no watch was worn.
 */
export async function readActiveCalories(
  accessToken: string,
  startIso: string,
  endIso: string,
): Promise<unknown> {
  const seconds = Math.max(1, Math.ceil((Date.parse(endIso) - Date.parse(startIso)) / 1000));
  const res = await googleFetch(
    `${api()}/users/me/dataTypes/active-energy-burned/dataPoints:rollUp`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        range: { startTime: startIso, endTime: endIso },
        windowSize: `${seconds}s`,
      }),
    },
  );
  if (!res.ok) throw await healthError(res);
  const json: unknown = await res.json().catch(() => undefined);
  if (json === undefined) throw new GoogleError('parse');
  return json;
}
