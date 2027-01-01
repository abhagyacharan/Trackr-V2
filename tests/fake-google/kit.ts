import { randomBytes } from 'node:crypto';
import { vi } from 'vitest';
import { FAKE_KCAL_PER_MIN, fakeDay, fakeHeartRate, startFakeGoogle } from './server.mjs';

// Integration-test helpers around the fake Google. Call `withFakeGoogle()` with top-level await
// BEFORE importing any app module (the env is parsed once, on first use), then import routes
// and data functions dynamically.

export type FakeGoogle = Awaited<ReturnType<typeof startFakeGoogle>>;

const VARS = [
  'GOOGLE_HEALTH_CLIENT_ID',
  'GOOGLE_HEALTH_CLIENT_SECRET',
  'TOKEN_ENC_KEY',
  'GOOGLE_OAUTH_URL',
  'GOOGLE_TOKEN_URL',
  'GOOGLE_HEALTH_API_URL',
  'DISABLE_JOBS',
] as const;

export const FAKE_CLIENT_ID = 'fake-health-client.apps.googleusercontent.com';

/** Starts the fake on a free port and points the app's Health env at it. */
export async function withFakeGoogle(): Promise<{ fake: FakeGoogle; stop: () => Promise<void> }> {
  const fake = await startFakeGoogle({ port: 0 });
  const saved = Object.fromEntries(VARS.map((k) => [k, process.env[k]]));
  Object.assign(process.env, {
    GOOGLE_HEALTH_CLIENT_ID: FAKE_CLIENT_ID,
    GOOGLE_HEALTH_CLIENT_SECRET: 'fake-health-client-secret',
    TOKEN_ENC_KEY: randomBytes(32).toString('base64'),
    GOOGLE_OAUTH_URL: fake.url,
    GOOGLE_TOKEN_URL: fake.url,
    GOOGLE_HEALTH_API_URL: fake.url,
    DISABLE_JOBS: '1',
  });
  fake.control.clientId = FAKE_CLIENT_ID;
  return {
    fake,
    stop: async () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await fake.close();
    },
  };
}

/** Records every console line (silenced) so a test can prove no secret was logged. */
export function captureConsole(): { lines: string[]; restore: () => void } {
  const lines: string[] = [];
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
      lines.push(
        args
          .map((a) => {
            if (a instanceof Error) return `${a.name}: ${a.message}\n${a.stack ?? ''}`;
            if (typeof a === 'string') return a;
            try {
              return JSON.stringify(a);
            } catch {
              return String(a);
            }
          })
          .join(' '),
      );
    }),
  );
  return { lines, restore: () => spies.forEach((s) => s.mockRestore()) };
}

/** Patterns that must never appear in a log line: fake tokens and codes, emails. */
export const SECRET_PATTERNS = [/fake-access-/, /fake-refresh-/, /fake-code-/, /@example\.com/];

type Who = { cookie: string; ip: string };

const appUrl = () => (process.env.BETTER_AUTH_URL ?? '').replace(/\/$/, '');

/** GET /api/google/connect through the real route handler. */
export async function callConnect(u: Who | null): Promise<Response> {
  const { GET } = await import('@/app/api/google/connect/route');
  const headers = new Headers({ 'x-forwarded-for': u?.ip ?? '10.255.0.1' });
  if (u) headers.set('cookie', u.cookie);
  return GET(new Request(`${appUrl()}/api/google/connect`, { headers }));
}

/** GET a callback URL through the real route handler, with the given cookies. */
export async function callCallback(url: string, cookie: string, ip: string): Promise<Response> {
  const { GET } = await import('@/app/api/google/callback/route');
  return GET(new Request(url, { headers: { cookie, 'x-forwarded-for': ip } }));
}

/** The pending OAuth cookie a connect response set, as `name=value`. */
export const pendingFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith('trackr_google_oauth='))
    ?.split(';')[0] ?? '';

/**
 * The whole browser round trip: connect → consent at the fake → callback. `tamper` changes
 * the callback URL before it is followed. Returns the callback's 302 target (path + query).
 */
export async function connectFlow(
  u: Who,
  opts: { tamper?: (callback: URL) => void; cookie?: (pending: string) => string } = {},
): Promise<{ location: string; callback: Response; consentUrl: URL }> {
  const res = await callConnect(u);
  const consentUrl = new URL(res.headers.get('location') ?? '');
  const consent = await fetch(consentUrl, { redirect: 'manual' });
  const back = new URL(consent.headers.get('location') ?? '');
  opts.tamper?.(back);
  const pending = pendingFrom(res);
  const cookie = [u.cookie, opts.cookie ? opts.cookie(pending) : pending]
    .filter(Boolean)
    .join('; ');
  const callback = await callCallback(back.toString(), cookie, u.ip);
  const loc = new URL(callback.headers.get('location') ?? '');
  return { location: loc.pathname + loc.search, callback, consentUrl };
}

/** The dates (oldest first) of the 30 days ending `today` that the fake has any data for. */
export function fakeDatesWithData(healthUserId: string, today: string): string[] {
  const out: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const date = new Date(Date.parse(`${today}T00:00:00Z`) - i * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const d = fakeDay(healthUserId, date);
    if (d.steps != null || d.activeMinutes != null || d.caloriesKcal != null || d.distanceM != null)
      out.push(date);
  }
  return out;
}

/** How many activity_day rows a 30-day sync ending today (UTC) stores for the fake account. */
export const fakeRowCount = (healthUserId = 'fake-health-user-1', today = utcToday()) =>
  fakeDatesWithData(healthUserId, today).length;

const utcToday = () => new Date().toISOString().slice(0, 10);

/**
 * What a full read of [from, to) should store for the fake account, worked out here from the
 * readings one by one (`everyS` apart, minus those `skip` names) so it does not share code with
 * the app's reduction.
 */
export function fakeHeart(
  from: Date,
  to: Date,
  opts: { everyS?: number; skip?: (at: number) => boolean; healthUserId?: string } = {},
): { avgBpm: number; maxBpm: number; series: (number | null)[] } {
  const every = (opts.everyS ?? 5) * 1000;
  const steps: number[][] = [];
  for (let t = from.getTime(); t < to.getTime(); t += 15_000) steps.push([]);
  let max = 0;
  for (let at = Math.ceil(from.getTime() / every) * every; at < to.getTime(); at += every) {
    if (opts.skip?.(at)) continue;
    const bpm = fakeHeartRate(opts.healthUserId ?? 'fake-health-user-1', at);
    steps[Math.floor((at - from.getTime()) / 15_000)].push(bpm);
    max = Math.max(max, bpm);
  }
  const mean = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  const series = steps.map((v) => (v.length ? mean(v) : null));
  return { avgBpm: mean(series.filter((v) => v != null)), maxBpm: max, series };
}

/** The active calories the fake has for [from, to), as Trackr stores them. */
export const fakeKcal = (from: Date, to: Date) =>
  Math.round(((to.getTime() - from.getTime()) / 60_000) * FAKE_KCAL_PER_MIN);
