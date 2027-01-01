// A fake Google for tests: OAuth consent, token, revoke and the Health API v4 endpoints Trackr
// uses (identity, the four dailyRollUp types, M6's sleep reconcile and the daily resting heart
// rate and HRV lists, and M8's heart rate reconcile and active calories rollUp), with the response shapes the spike saw (decisions 2026-12-14) and
// the M6 docs describe (spec m6-sleep-heart "What Google offers"). Dependency-free. Integration tests import `startFakeGoogle()`; the
// e2e suite runs this file (`node tests/fake-google/server.mjs`, port FAKE_GOOGLE_PORT, 3199).
//
// Paths mirror Google's, so the app only swaps base URLs:
//   GOOGLE_OAUTH_URL      = <fake>   → GET  /o/oauth2/v2/auth
//   GOOGLE_TOKEN_URL      = <fake>   → POST /token, POST /revoke
//   GOOGLE_HEALTH_API_URL = <fake>   → GET  /v4/users/me/identity,
//                                      POST /v4/users/me/dataTypes/{type}/dataPoints:dailyRollUp
//                                      GET  /v4/users/me/dataTypes/sleep/dataPoints:reconcile
//                                      GET  /v4/users/me/dataTypes/daily-resting-heart-rate/dataPoints
//                                      GET  /v4/users/me/dataTypes/daily-heart-rate-variability/dataPoints
//                                      GET  /v4/users/me/dataTypes/heart-rate/dataPoints:reconcile
//                                      POST /v4/users/me/dataTypes/active-energy-burned/dataPoints:rollUp
//
// Scopes: consent grants what was asked minus `withhold` (the person unticked sleep and/or heart
// rate); `withdrawn` takes a scope away from every grant later (the person removed it at
// Google): a sleep or heart read without its scope answers 403 PERMISSION_DENIED.
//
// Control (tests): POST /__control with a JSON patch of `control` below, POST /__reset,
// GET /__calls (every request, without secrets). Control is global to the process, so tests
// that change it must not run in parallel with each other.

import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const HEALTH_SCOPE =
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';
export const SLEEP_SCOPE = 'https://www.googleapis.com/auth/googlehealth.sleep.readonly';
export const HEART_SCOPE =
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly';
const GROUP_SCOPE = { sleep: SLEEP_SCOPE, heart: HEART_SCOPE };

/** Days a dailyRollUp range may span, per type (architecture.md, Health API row). */
const MAX_RANGE_DAYS = { steps: 90, distance: 90, 'total-calories': 14, 'active-minutes': 14 };

/**
 * @typedef {object} Control
 * @property {'approve' | 'deny'} consent  'deny' sends error=access_denied back.
 * @property {string | null} grantScope  The scope the token response reports (null: as asked).
 * @property {string} healthUserId  The account the next consent signs in as.
 * @property {boolean} linked  false: identity and rollups answer 400 ACCOUNT_NOT_LINKED.
 * @property {number} accessExpiresIn  expires_in of new access tokens (s).
 * @property {number | null} refreshExpiresIn  refresh_token_expires_in (s); null leaves it out.
 * @property {'invalid_grant' | 429 | 500 | null} refreshError  How the refresh grant fails.
 * @property {429 | 500 | 503 | null} healthStatus  Every Health API call answers this status.
 * @property {string | null} clientId  When set, the client id the token endpoint accepts.
 * @property {number} rollupDelayMs  dailyRollUp answers after this long (in-flight tests).
 * @property {('sleep' | 'heart')[]} withhold  Scopes the next consent leaves unticked.
 * @property {('sleep' | 'heart')[]} withdrawn  Scopes taken from every grant (403 on their reads).
 * @property {number | null} maxPageSize  Caps the page size of the M6 and M8 reads (paging tests).
 * @property {number} sleepOffsetS  UTC offset (s) of the fake's sleep sessions.
 * @property {{ type: string; reason: string } | null} healthForbidden  Reads of that data type
 *   (e.g. 'daily-heart-rate-variability') answer 403 PERMISSION_DENIED with that ErrorInfo
 *   reason (e.g. 'SERVICE_DISABLED'): a refusal that is not a missing scope.
 * @property {string[]} missingHealthDates  Dates (YYYY-MM-DD) with no sleep, resting HR or HRV
 *   point any more (the person deleted the night at Google).
 * @property {boolean} junkHealthPoints  Each sleep or heart response gets one more point of an
 *   unknown shape (Trackr skips and counts it).
 * @property {'sleep' | 'heart' | null} brokenHealth  That group answers a body that is not a
 *   `{ dataPoints }` response (parse-error tests).
 * @property {number} heartRateEveryS  Seconds between heart rate readings (whole seconds).
 * @property {{ from: string; to: string } | null} heartRateGap  No readings between these instants.
 * @property {boolean} heartRateEmpty  No heart rate readings at all.
 * @property {string | null} heartRateSyncedTo  Readings (and active calories) exist only before
 *   this instant: the watch has synced up to here. null: everything is there.
 * @property {boolean} heartRateDoubled  Every reading comes twice, as from a second device.
 * @property {string[] | null} heartRateSets  The instants sets were logged: the heart rate peaks
 *   there. null: a set every 3 minutes.
 * @property {number} heartRateDelayMs  Heart rate answers after this long (in-flight tests).
 * @property {403 | 429 | 500 | 503 | null} heartRateStatus  Heart rate reads alone answer this
 *   status; 403 is a missing scope (any other 403: `healthForbidden` with type 'heart-rate').
 * @property {429 | 500 | 503 | null} caloriesStatus  Active calories reads alone answer this status.
 */

/** @returns {Control} */
const defaultControl = () => ({
  consent: 'approve',
  grantScope: null,
  healthUserId: 'fake-health-user-1',
  linked: true,
  accessExpiresIn: 3599,
  refreshExpiresIn: 604799,
  refreshError: null,
  healthStatus: null,
  clientId: null,
  rollupDelayMs: 0,
  withhold: [],
  withdrawn: [],
  maxPageSize: null,
  sleepOffsetS: 0,
  brokenHealth: null,
  healthForbidden: null,
  missingHealthDates: [],
  junkHealthPoints: false,
  heartRateEveryS: 5,
  heartRateGap: null,
  heartRateEmpty: false,
  heartRateSyncedTo: null,
  heartRateDoubled: false,
  heartRateSets: null,
  heartRateDelayMs: 0,
  heartRateStatus: null,
  caloriesStatus: null,
});

const pad = (n, w = 2) => String(n).padStart(w, '0');
const isoOf = ({ year, month, day }) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
const civilOf = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
};
const addDays = (iso, n) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
};

/**
 * The deterministic day the fake serves for `healthUserId` on `date` (YYYY-MM-DD), as Trackr
 * should store it: null values are days Google leaves out. Every 7th day has no steps,
 * distance or active minutes (the watch was off), but calories (a resting estimate) are there.
 * A day whose number is 5 mod 11 has no data point of any type (all four null: no row).
 */
export function fakeDay(healthUserId, date) {
  const h = hash(`${healthUserId}|${date}`);
  const off = dayNumber(date) % 7 === 3;
  const blank = dayNumber(date) % 11 === 5;
  const light = 20 + (h % 40);
  const moderate = h % 5 === 0 ? 0 : 5 + (h % 25);
  const vigorous = h % 3 === 0 ? 0 : h % 17;
  return {
    steps: blank || off ? null : 3000 + (h % 9000),
    // MODERATE + VIGOROUS; LIGHT never counts (decisions M3).
    activeMinutes: blank || off ? null : moderate + vigorous,
    caloriesKcal: blank ? null : Math.round(1800 + (h % 1200) + 0.4),
    distanceM: blank || off ? null : Math.round((2_000_000 + (h % 7_000_000) + 400) / 1000),
    // Raw parts, for building the response.
    raw: {
      light,
      moderate,
      vigorous,
      kcal: 1800 + (h % 1200) + 0.4,
      mm: 2_000_000 + (h % 7_000_000) + 400,
    },
  };
}

/** A local wall-clock time on `date` + `days` in a zone `offsetS` east of UTC → epoch ms. */
const localMs = (date, days, hh, mm, offsetS) =>
  Date.parse(`${addDays(date, days)}T00:00:00Z`) + (hh * 60 + mm) * 60_000 - offsetS * 1000;
const isoMs = (ms) => new Date(ms).toISOString();

/**
 * The deterministic sleep and heart values the fake serves for the night that ends on `date`
 * (local) and the day `date`, as Trackr should store them. Every 9th day (number 2 mod 9) has
 * no night recorded; every 4th day has a nap in the afternoon (it must never count); every
 * 10th day (number 7 mod 10) has no resting heart rate and every 6th (number 1 mod 6) no HRV.
 */
export function fakeHealthDay(healthUserId, date, offsetS = 0) {
  const h = hash(`sleep|${healthUserId}|${date}`);
  const n = dayNumber(date);
  let sleep = null;
  if (n % 9 !== 2) {
    const deep = 50 + (h % 50);
    const light = 180 + ((h >>> 8) % 90);
    const rem = 70 + ((h >>> 16) % 50);
    const awake = 20 + ((h >>> 4) % 30);
    const asleep = deep + light + rem;
    const inBed = asleep + awake;
    // Bed at 22:30 + up to 89 min the evening before; wake inBed minutes later.
    const start = localMs(date, -1, 22, 30 + ((h >>> 12) % 90), offsetS);
    const end = start + inBed * 60_000;
    sleep = {
      sleepMin: asleep,
      inBedMin: inBed,
      deepMin: deep,
      lightMin: light,
      remMin: rem,
      awakeMin: awake,
      sleepStart: isoMs(start),
      sleepEnd: isoMs(end),
    };
  }
  return {
    sleep,
    nap: n % 4 === 0,
    restingHr: n % 10 === 7 ? null : 50 + (h % 20),
    hrvMs: n % 6 === 1 ? null : 25 + (h % 50),
    // Raw HRV with a fraction, as Google sends it (Trackr rounds).
    hrvRaw: 25 + (h % 50) + 0.3,
  };
}

/** By default a set is logged every 3 minutes (on the clock). */
const SET_EVERY_MS = 180_000;

/**
 * The deterministic heart rate (bpm) while lifting: it climbs for the 40 s of a set to a peak of
 * 138 to 152 when the set is logged, then falls back towards about 95 over the rest.
 * `sets` are the instants (epoch ms) sets were logged; null for one every 3 minutes.
 */
export function fakeHeartRate(healthUserId, atMs, sets = null) {
  const before = sets
    ? Math.max(-Infinity, ...sets.filter((s) => s <= atMs))
    : Math.floor(atMs / SET_EVERY_MS) * SET_EVERY_MS;
  const after = sets ? Math.min(Infinity, ...sets.filter((s) => s > atMs)) : before + SET_EVERY_MS;
  const rest = 92 + (hash(`rest|${healthUserId}`) % 6);
  const over = (set) => 138 + (hash(`set|${healthUserId}|${set}`) % 15) - rest;
  const falling = before === -Infinity ? 0 : over(before) * Math.exp((before - atMs) / 45_000);
  const climb = (40_000 - (after - atMs)) / 40_000;
  const rising = climb > 0 ? over(after) * climb : 0;
  return Math.round(rest + Math.max(falling, rising));
}

/** When the fake has readings in [fromMs, toMs), oldest first: whole multiples of `everyS`. */
function readingTimes(fromMs, toMs, control) {
  if (control.heartRateEmpty) return [];
  const step = control.heartRateEveryS * 1000;
  const end = control.heartRateSyncedTo
    ? Math.min(toMs, Date.parse(control.heartRateSyncedTo))
    : toMs;
  const gap = control.heartRateGap;
  const out = [];
  for (let at = Math.ceil(fromMs / step) * step; at < end; at += step) {
    if (gap && at >= Date.parse(gap.from) && at < Date.parse(gap.to)) continue;
    out.push(at);
    if (control.heartRateDoubled) out.push(at);
  }
  return out;
}

const heartRatePoint = (healthUserId, atMs, sets) => ({
  heartRate: {
    sampleTime: { physicalTime: isoMs(atMs), utcOffset: '0s' },
    metadata: { motionContext: 'ACTIVE', sensorLocation: 'WRIST' },
    beatsPerMinute: String(fakeHeartRate(healthUserId, atMs, sets)),
  },
});

/** Active calories the fake burns per minute (a fraction, as Google sends kcal). */
export const FAKE_KCAL_PER_MIN = 7.3;

const offsetDuration = (offsetS) => `${offsetS}s`;

/** The sleep data points (main sleep and nap) that end on local `date`. */
function sleepPoints(healthUserId, date, offsetS) {
  const day = fakeHealthDay(healthUserId, date, offsetS);
  const points = [];
  const interval = (startMs, endMs) => ({
    startTime: isoMs(startMs),
    startUtcOffset: offsetDuration(offsetS),
    endTime: isoMs(endMs),
    endUtcOffset: offsetDuration(offsetS),
  });
  if (day.sleep) {
    const s = day.sleep;
    const start = Date.parse(s.sleepStart);
    const end = Date.parse(s.sleepEnd);
    points.push({
      dataPointName: `users/me/dataTypes/sleep/dataPoints/main-${date}`,
      sleep: {
        interval: interval(start, end),
        type: 'STAGES',
        stages: [
          { startTime: isoMs(start), endTime: isoMs(start + s.lightMin * 60_000), type: 'LIGHT' },
        ],
        metadata: { mainSleep: true, processed: true },
        summary: {
          minutesInSleepPeriod: String(s.inBedMin),
          minutesAsleep: String(s.sleepMin),
          minutesAwake: String(s.awakeMin),
          minutesToFallAsleep: '7',
          stagesSummary: [
            { type: 'LIGHT', minutes: String(s.lightMin), count: '24' },
            { type: 'DEEP', minutes: String(s.deepMin), count: '4' },
            { type: 'REM', minutes: String(s.remMin), count: '6' },
            { type: 'AWAKE', minutes: String(s.awakeMin), count: '19' },
          ],
        },
      },
    });
  }
  if (day.nap) {
    // A long afternoon nap (more minutes than some nights would be, never the main sleep).
    const start = localMs(date, 0, 13, 0, offsetS);
    const end = localMs(date, 0, 16, 30, offsetS);
    points.push({
      dataPointName: `users/me/dataTypes/sleep/dataPoints/nap-${date}`,
      sleep: {
        interval: interval(start, end),
        type: 'CLASSIC',
        metadata: { mainSleep: false, processed: true },
        summary: {
          minutesInSleepPeriod: '210',
          minutesAsleep: '200',
          minutesAwake: '10',
          stagesSummary: [{ type: 'LIGHT', minutes: '200', count: '1' }],
        },
      },
    });
  }
  return points;
}

/** Parses `{field} >= "a" AND {field} < "b"` (dates); null when it is not that. */
function dateRangeFilter(filter, field) {
  const f = field.replace(/\./g, '\\.');
  const m = new RegExp(
    `^${f} >= "(\\d{4}-\\d{2}-\\d{2})" AND ${f} < "(\\d{4}-\\d{2}-\\d{2})"$`,
  ).exec(filter ?? '');
  return m ? { start: m[1], end: m[2] } : null;
}

/** An RFC 3339 instant (not a bare date) → epoch ms, else NaN. */
const instantMs = (s) =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(s ?? '')
    ? Date.parse(s)
    : NaN;

/** Parses `{field} >= "a" AND {field} < "b"` (instants); null when it is not that. */
function instantRangeFilter(filter, field) {
  const f = field.replace(/\./g, '\\.');
  const m = new RegExp(`^${f} >= "([^"]+)" AND ${f} < "([^"]+)"$`).exec(filter ?? '');
  const ok = m && Number.isFinite(instantMs(m[1])) && Number.isFinite(instantMs(m[2]));
  return ok && instantMs(m[1]) < instantMs(m[2]) ? { start: m[1], end: m[2] } : null;
}

/** A 403 PERMISSION_DENIED with an ErrorInfo `reason` other than a missing scope. */
const forbidden = (reason) => ({
  error: {
    code: 403,
    message: 'The caller does not have permission.',
    status: 'PERMISSION_DENIED',
    details: [
      { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain: 'googleapis.com' },
    ],
  },
});

const PERMISSION_DENIED = {
  error: {
    code: 403,
    message: 'Request had insufficient authentication scopes.',
    status: 'PERMISSION_DENIED',
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
        reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT',
        domain: 'googleapis.com',
      },
    ],
  },
};

function rollupPoint(type, date, day) {
  const point = {
    civilStartTime: { date: civilOf(date), time: {} },
    civilEndTime: { date: civilOf(addDays(date, 1)), time: {} },
  };
  switch (type) {
    case 'steps':
      return { ...point, steps: { countSum: String(day.steps) } };
    case 'distance':
      return { ...point, distance: { millimetersSum: String(day.raw.mm) } };
    case 'total-calories':
      return { ...point, totalCalories: { kcalSum: day.raw.kcal } };
    case 'active-minutes': {
      const levels = [{ activityLevel: 'LIGHT', activeMinutesSum: String(day.raw.light) }];
      if (day.raw.moderate)
        levels.push({ activityLevel: 'MODERATE', activeMinutesSum: String(day.raw.moderate) });
      if (day.raw.vigorous)
        levels.push({ activityLevel: 'VIGOROUS', activeMinutesSum: String(day.raw.vigorous) });
      return { ...point, activeMinutes: { activeMinutesRollupByActivityLevel: levels } };
    }
  }
  return point;
}

const NOT_LINKED = {
  error: {
    code: 400,
    message: 'The user has not linked a Fitbit account.',
    status: 'FAILED_PRECONDITION',
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
        reason: 'ACCOUNT_NOT_LINKED',
        domain: 'health.googleapis.com',
        metadata: { redirect_uri: 'https://fitbit.google.com/auth/signup' },
      },
    ],
  },
};

const statusError = (status) => ({
  error: {
    code: status,
    message: status === 429 ? 'Quota exceeded.' : 'Backend error.',
    status: status === 429 ? 'RESOURCE_EXHAUSTED' : 'UNAVAILABLE',
  },
});

/**
 * Starts the fake on `port` (0 picks a free one) on 127.0.0.1.
 * @param {{ port?: number }} [opts]
 */
export async function startFakeGoogle(opts = {}) {
  /** @type {Control} */
  const control = defaultControl();
  /** @type {{ method: string; path: string; grantType?: string; type?: string; dataType?: string; filter?: string; pageSize?: string; pageToken?: string; start?: string; end?: string; status: number }[]} */
  const calls = [];
  const codes = new Map(); // code → { challenge, redirectUri, clientId, scope, healthUserId }
  const accessTokens = new Map(); // token → { grant, expiresAt }
  const refreshTokens = new Map(); // token → grant
  const grants = new Map(); // grant id → { healthUserId, scope, revoked }
  let seq = 0;
  let rollupsStarted = 0;
  let heartReadsStarted = 0;

  const newGrant = (healthUserId, scope) => {
    const id = `g${++seq}`;
    grants.set(id, { healthUserId, scope, revoked: false });
    return id;
  };
  const issueAccess = (grant) => {
    const token = `fake-access-${randomBytes(12).toString('hex')}`;
    accessTokens.set(token, { grant, expiresAt: Date.now() + control.accessExpiresIn * 1000 });
    return token;
  };

  const reset = () => {
    Object.assign(control, defaultControl());
    calls.length = 0;
    rollupsStarted = 0;
    heartReadsStarted = 0;
    codes.clear();
    accessTokens.clear();
    refreshTokens.clear();
    grants.clear();
  };

  /** The grant behind a live access token in the Authorization header, or null. */
  /** A grant's scopes now: as consented, minus what `withdrawn` took away. */
  const scopeOf = (g) =>
    g.scope
      .split(/\s+/)
      .filter((s) => s && !control.withdrawn.some((k) => GROUP_SCOPE[k] === s))
      .join(' ');

  const grantOf = (req) => {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
    const t = m && accessTokens.get(m[1]);
    if (!t || t.expiresAt <= Date.now()) return null;
    const g = grants.get(t.grant);
    return g && !g.revoked ? g : null;
  };

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://fake.invalid');
    const call = { method: req.method ?? 'GET', path: url.pathname, status: 200 };
    const send = (status, body, headers = {}) => {
      call.status = status;
      if (!url.pathname.startsWith('/__')) calls.push(call);
      if (body === undefined) {
        res.writeHead(status, headers).end();
      } else {
        res
          .writeHead(status, { 'content-type': 'application/json', ...headers })
          .end(JSON.stringify(body));
      }
    };

    try {
      // --- control -------------------------------------------------------------------------
      if (url.pathname === '/__control' && req.method === 'POST') {
        const patch = JSON.parse((await readBody(req)) || '{}');
        for (const k of Object.keys(patch)) if (k in control) control[k] = patch[k];
        return send(200, control);
      }
      if (url.pathname === '/__reset' && req.method === 'POST') {
        reset();
        return send(200, control);
      }
      if (url.pathname === '/__calls' && req.method === 'GET') return send(200, calls);
      if (url.pathname === '/__health') return send(200, { ok: true });

      // --- consent -------------------------------------------------------------------------
      if (url.pathname === '/o/oauth2/v2/auth' && req.method === 'GET') {
        const p = url.searchParams;
        const redirectUri = p.get('redirect_uri');
        const required = ['client_id', 'redirect_uri', 'state', 'code_challenge', 'scope'];
        if (
          required.some((k) => !p.get(k)) ||
          p.get('response_type') !== 'code' ||
          p.get('code_challenge_method') !== 'S256'
        ) {
          return send(400, { error: 'invalid_request' });
        }
        const back = new URL(redirectUri);
        back.searchParams.set('state', p.get('state'));
        if (control.consent === 'deny') {
          back.searchParams.set('error', 'access_denied');
          return send(302, undefined, { location: back.toString() });
        }
        const code = `fake-code-${randomBytes(12).toString('hex')}`;
        // What the person ticked: everything asked for, minus what they left unticked.
        const granted =
          control.grantScope ??
          p
            .get('scope')
            .split(' ')
            .filter((s) => !control.withhold.some((k) => GROUP_SCOPE[k] === s))
            .join(' ');
        codes.set(code, {
          challenge: p.get('code_challenge'),
          redirectUri,
          clientId: p.get('client_id'),
          scope: granted,
          healthUserId: control.healthUserId,
        });
        back.searchParams.set('code', code);
        back.searchParams.set('scope', granted);
        return send(302, undefined, { location: back.toString() });
      }

      // --- token ---------------------------------------------------------------------------
      if (url.pathname === '/token' && req.method === 'POST') {
        const form = new URLSearchParams(await readBody(req));
        const grantType = form.get('grant_type') ?? '';
        call.grantType = grantType;
        const invalid = (description) =>
          send(400, { error: 'invalid_grant', error_description: description });
        if (!form.get('client_id') || !form.get('client_secret')) {
          return send(401, { error: 'invalid_client' });
        }
        if (control.clientId && form.get('client_id') !== control.clientId) {
          return send(401, { error: 'invalid_client' });
        }

        if (grantType === 'authorization_code') {
          const c = codes.get(form.get('code') ?? '');
          if (!c) return invalid('Malformed auth code.');
          codes.delete(form.get('code'));
          if (c.redirectUri !== form.get('redirect_uri')) return invalid('Bad redirect_uri.');
          if (c.clientId !== form.get('client_id')) return invalid('Bad client.');
          const verifier = form.get('code_verifier') ?? '';
          const challenge = createHash('sha256').update(verifier).digest('base64url');
          if (!verifier || challenge !== c.challenge) return invalid('Invalid code verifier.');
          const grant = newGrant(c.healthUserId, c.scope);
          const refresh = `fake-refresh-${randomBytes(12).toString('hex')}`;
          refreshTokens.set(refresh, grant);
          return send(200, {
            access_token: issueAccess(grant),
            expires_in: control.accessExpiresIn,
            refresh_token: refresh,
            ...(control.refreshExpiresIn == null
              ? {}
              : { refresh_token_expires_in: control.refreshExpiresIn }),
            scope: c.scope,
            token_type: 'Bearer',
          });
        }

        if (grantType === 'refresh_token') {
          if (control.refreshError === 429 || control.refreshError === 500) {
            return send(control.refreshError, { error: 'temporarily_unavailable' });
          }
          const grant = refreshTokens.get(form.get('refresh_token') ?? '');
          const g = grant && grants.get(grant);
          if (control.refreshError === 'invalid_grant' || !g || g.revoked) {
            return invalid('Token has been expired or revoked.');
          }
          return send(200, {
            access_token: issueAccess(grant),
            expires_in: control.accessExpiresIn,
            scope: scopeOf(g),
            token_type: 'Bearer',
          });
        }
        return send(400, { error: 'unsupported_grant_type' });
      }

      // --- revoke --------------------------------------------------------------------------
      if (url.pathname === '/revoke' && req.method === 'POST') {
        const token = new URLSearchParams(await readBody(req)).get('token') ?? '';
        const grant = refreshTokens.get(token) ?? accessTokens.get(token)?.grant;
        const g = grant && grants.get(grant);
        if (!g) return send(400, { error: 'invalid_token' });
        g.revoked = true;
        return send(200, {});
      }

      // --- Health API ----------------------------------------------------------------------
      if (url.pathname.startsWith('/v4/')) {
        const g = grantOf(req);
        if (!g) return send(401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
        if (control.healthStatus)
          return send(control.healthStatus, statusError(control.healthStatus));
        if (!control.linked) return send(400, NOT_LINKED);

        if (url.pathname === '/v4/users/me/identity' && req.method === 'GET') {
          return send(200, {
            name: 'users/me/identity',
            healthUserId: g.healthUserId,
            legacyUserId: `LEGACY${hash(g.healthUserId) % 100000}`,
          });
        }

        const health = /^\/v4\/users\/me\/dataTypes\/([a-z-]+)\/dataPoints(:reconcile)?$/.exec(
          url.pathname,
        );
        if (health && req.method === 'GET') {
          const [, type, reconcile] = health;
          const spec = {
            sleep: { group: 'sleep', field: 'sleep.interval.civil_end_time', reconcile: true },
            'daily-resting-heart-rate': {
              group: 'heart',
              field: 'daily_resting_heart_rate.date',
              reconcile: false,
            },
            'daily-heart-rate-variability': {
              group: 'heart',
              field: 'daily_heart_rate_variability.date',
              reconcile: false,
            },
            'heart-rate': {
              group: 'heart',
              field: 'heart_rate.sample_time.physical_time',
              reconcile: true,
            },
          }[type];
          call.dataType = type;
          const p = url.searchParams;
          call.filter = p.get('filter') ?? '';
          if (p.get('pageSize')) call.pageSize = p.get('pageSize');
          if (p.get('pageToken')) call.pageToken = p.get('pageToken');
          // Trackr reads sleep and heart rate with reconcile and the daily types with list;
          // anything else is a mistake the test should see.
          if (!spec || Boolean(reconcile) !== spec.reconcile)
            return send(404, { error: { code: 404 } });
          const heartRate = type === 'heart-rate';
          if (
            !scopeOf(g).split(' ').includes(GROUP_SCOPE[spec.group]) ||
            (heartRate && control.heartRateStatus === 403)
          ) {
            return send(403, PERMISSION_DENIED, {
              'www-authenticate': `Bearer realm="https://accounts.google.com/", error="insufficient_scope", scope="${GROUP_SCOPE[spec.group]}"`,
            });
          }
          if (control.healthForbidden?.type === type) {
            return send(403, forbidden(control.healthForbidden.reason));
          }
          if (heartRate && control.heartRateStatus) {
            return send(control.heartRateStatus, statusError(control.heartRateStatus));
          }
          const r = heartRate
            ? instantRangeFilter(call.filter, spec.field)
            : dateRangeFilter(call.filter, spec.field);
          if (!r || r.end <= r.start) {
            return send(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
          }
          call.start = r.start;
          call.end = r.end;
          if (control.brokenHealth === spec.group) return send(200, { dataPoints: 'not a list' });
          if (heartRate) {
            heartReadsStarted += 1;
            if (control.heartRateDelayMs > 0) {
              await new Promise((done) => setTimeout(done, control.heartRateDelayMs));
            }
            // Newest first; only the page asked for is built (a day at 1 s is 86,400 points).
            const times = readingTimes(instantMs(r.start), instantMs(r.end), control).reverse();
            const sets = control.heartRateSets?.map((s) => Date.parse(s)) ?? null;
            const size = Math.min(
              Number(p.get('pageSize') || 1440),
              control.maxPageSize ?? 10_000,
              10_000,
            );
            const from = Number(p.get('pageToken') || 0);
            const page = times
              .slice(from, from + size)
              .map((at) => heartRatePoint(g.healthUserId, at, sets));
            if (control.junkHealthPoints) page.push({ unknownShape: {} });
            return send(200, {
              ...(page.length ? { dataPoints: page } : {}),
              ...(from + size < times.length ? { nextPageToken: String(from + size) } : {}),
            });
          }
          const offsetS = control.sleepOffsetS;
          const points = [];
          // Newest first; days without a value are left out.
          for (let d = addDays(r.end, -1); d >= r.start; d = addDays(d, -1)) {
            if (control.missingHealthDates.includes(d)) continue;
            if (type === 'sleep') {
              points.push(...sleepPoints(g.healthUserId, d, offsetS).reverse());
              continue;
            }
            const day = fakeHealthDay(g.healthUserId, d, offsetS);
            const name = `users/me/dataTypes/${type}/dataPoints/${d}`;
            if (type === 'daily-resting-heart-rate' && day.restingHr != null) {
              points.push({
                name,
                dailyRestingHeartRate: { date: civilOf(d), beatsPerMinute: String(day.restingHr) },
              });
            }
            if (type === 'daily-heart-rate-variability' && day.hrvMs != null) {
              points.push({
                name,
                dailyHeartRateVariability: {
                  date: civilOf(d),
                  averageHeartRateVariabilityMilliseconds: day.hrvRaw,
                  deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds: day.hrvRaw + 8,
                },
              });
            }
          }
          if (control.junkHealthPoints) {
            points.push({ name: `users/me/dataTypes/${type}/dataPoints/junk`, unknownShape: {} });
          }
          // Sleep pages hold at most 25 (Google clamps); the daily types 1440.
          let size = Number(p.get('pageSize') || (type === 'sleep' ? 25 : 1440));
          if (type === 'sleep') size = Math.min(size, 25);
          if (control.maxPageSize) size = Math.min(size, control.maxPageSize);
          const from = Number(p.get('pageToken') || 0);
          const page = points.slice(from, from + size);
          const next = from + size < points.length ? String(from + size) : '';
          return send(200, {
            ...(page.length ? { dataPoints: page } : {}),
            ...(next ? { nextPageToken: next } : {}),
          });
        }

        const m = /^\/v4\/users\/me\/dataTypes\/([a-z-]+)\/dataPoints:dailyRollUp$/.exec(
          url.pathname,
        );
        if (m && req.method === 'POST') {
          const type = m[1];
          call.type = type;
          rollupsStarted += 1;
          if (control.rollupDelayMs > 0) {
            await new Promise((r) => setTimeout(r, control.rollupDelayMs));
          }
          if (!(type in MAX_RANGE_DAYS)) return send(404, { error: { code: 404 } });
          const body = JSON.parse((await readBody(req)) || '{}');
          const s = body?.range?.start?.date;
          const e = body?.range?.end?.date;
          if (!s || !e || body.windowSizeDays !== 1) {
            return send(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
          }
          const start = isoOf(s);
          const end = isoOf(e); // exclusive
          call.start = start;
          call.end = end;
          const span = dayNumber(end) - dayNumber(start);
          if (span < 1 || span > MAX_RANGE_DAYS[type]) {
            return send(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
          }
          const points = [];
          // Newest first, as Google sends them; days without data are left out.
          for (let d = addDays(end, -1); d >= start; d = addDays(d, -1)) {
            const day = fakeDay(g.healthUserId, d);
            const has = {
              steps: day.steps != null,
              distance: day.distanceM != null,
              'total-calories': day.caloriesKcal != null,
              'active-minutes': day.activeMinutes != null,
            }[type];
            if (has) points.push(rollupPoint(type, d, day));
          }
          return send(200, points.length ? { rollupDataPoints: points } : {});
        }

        if (
          url.pathname === '/v4/users/me/dataTypes/active-energy-burned/dataPoints:rollUp' &&
          req.method === 'POST'
        ) {
          call.type = 'active-energy-burned';
          if (control.caloriesStatus) {
            return send(control.caloriesStatus, statusError(control.caloriesStatus));
          }
          const body = JSON.parse((await readBody(req)) || '{}');
          const start = instantMs(body?.range?.startTime);
          const end = instantMs(body?.range?.endTime);
          const windowS = Number(/^(\d+(?:\.\d+)?)s$/.exec(body?.windowSize ?? '')?.[1]);
          // Trackr asks for the workout as one window; more is a mistake the test should see.
          if (!(start < end) || !(windowS >= 1) || start + windowS * 1000 < end) {
            return send(400, { error: { code: 400, status: 'INVALID_ARGUMENT' } });
          }
          call.start = body.range.startTime;
          call.end = body.range.endTime;
          const synced = readingTimes(start, end, { ...control, heartRateGap: null });
          const until = Math.min(end, Date.parse(control.heartRateSyncedTo ?? body.range.endTime));
          const window = { startTime: body.range.startTime, endTime: body.range.endTime };
          return send(200, {
            rollupDataPoints: [
              synced.length
                ? {
                    ...window,
                    activeEnergyBurned: { kcalSum: ((until - start) / 60_000) * FAKE_KCAL_PER_MIN },
                  }
                : window,
            ],
          });
        }
        return send(404, { error: { code: 404 } });
      }

      return send(404, { error: 'not_found' });
    } catch {
      return send(500, { error: 'fake_failed' });
    }
  });

  await new Promise((resolve) => server.listen(opts.port ?? 0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    control,
    calls,
    reset,
    /** True once `token` (access or refresh) or its grant was revoked. */
    isRevoked(token) {
      const grant = refreshTokens.get(token) ?? accessTokens.get(token)?.grant;
      return grant ? grants.get(grant)?.revoked === true : false;
    },
    /** dailyRollUp requests received so far (counted on arrival, before any delay). */
    rollupsStarted: () => rollupsStarted,
    /** Heart rate requests received so far (counted after auth, before any delay). */
    heartReadsStarted: () => heartReadsStarted,
    /** Every refresh token issued so far, oldest first. */
    refreshTokens: () => [...refreshTokens.keys()],
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve(undefined));
      }),
  };
}

// Run directly (e2e): `node tests/fake-google/server.mjs`.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.FAKE_GOOGLE_PORT ?? 3199);
  const fake = await startFakeGoogle({ port });
  console.log(`[fake-google] listening on ${fake.url}`);
}
