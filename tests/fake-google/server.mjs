// A fake Google for tests: OAuth consent, token, revoke and the Health API v4 endpoints Trackr
// uses (identity and the four dailyRollUp types), with the response shapes the spike saw
// (decisions 2026-12-14). Dependency-free. Integration tests import `startFakeGoogle()`; the
// e2e suite runs this file (`node tests/fake-google/server.mjs`, port FAKE_GOOGLE_PORT, 3199).
//
// Paths mirror Google's, so the app only swaps base URLs:
//   GOOGLE_OAUTH_URL      = <fake>   → GET  /o/oauth2/v2/auth
//   GOOGLE_TOKEN_URL      = <fake>   → POST /token, POST /revoke
//   GOOGLE_HEALTH_API_URL = <fake>   → GET  /v4/users/me/identity,
//                                      POST /v4/users/me/dataTypes/{type}/dataPoints:dailyRollUp
//
// Control (tests): POST /__control with a JSON patch of `control` below, POST /__reset,
// GET /__calls (every request, without secrets). Control is global to the process, so tests
// that change it must not run in parallel with each other.

import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const HEALTH_SCOPE =
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';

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
  /** @type {{ method: string; path: string; grantType?: string; type?: string; start?: string; end?: string; status: number }[]} */
  const calls = [];
  const codes = new Map(); // code → { challenge, redirectUri, clientId, scope, healthUserId }
  const accessTokens = new Map(); // token → { grant, expiresAt }
  const refreshTokens = new Map(); // token → grant
  const grants = new Map(); // grant id → { healthUserId, scope, revoked }
  let seq = 0;
  let rollupsStarted = 0;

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
    codes.clear();
    accessTokens.clear();
    refreshTokens.clear();
    grants.clear();
  };

  /** The grant behind a live access token in the Authorization header, or null. */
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
        codes.set(code, {
          challenge: p.get('code_challenge'),
          redirectUri,
          clientId: p.get('client_id'),
          scope: control.grantScope ?? p.get('scope'),
          healthUserId: control.healthUserId,
        });
        back.searchParams.set('code', code);
        back.searchParams.set('scope', control.grantScope ?? p.get('scope'));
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
            scope: g.scope,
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
