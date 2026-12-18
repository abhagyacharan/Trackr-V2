import { z } from 'zod';

// Empty strings (KEY= in .env files) count as unset.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  BETTER_AUTH_URL: z.url(),

  TEST_DATABASE_URL: optional(z.string().min(1)),
  GIT_SHA: optional(z.string()),

  GOOGLE_CLIENT_ID: optional(z.string()),
  GOOGLE_CLIENT_SECRET: optional(z.string()),
  GOOGLE_HEALTH_CLIENT_ID: optional(z.string()),
  GOOGLE_HEALTH_CLIENT_SECRET: optional(z.string()),
  TOKEN_ENC_KEY: optional(
    z.string().refine((s) => Buffer.from(s, 'base64').length === 32, 'must be 32 bytes, base64'),
  ),
  RESEND_API_KEY: optional(z.string()),
  EMAIL_FROM: optional(z.string()),
  FITBIT_ACCESS_CONTACT: optional(z.string()),
  // The contact address on /privacy and /terms (spec m4-account-data, decision 1).
  CONTACT_EMAIL: optional(z.email()),
  BACKUP_AGE_RECIPIENT: optional(z.string()),
  // "1" exposes GET /api/dev/outbox (dev and e2e only); ignored while RESEND_API_KEY is set.
  ENABLE_DEV_OUTBOX: optional(z.enum(['0', '1'])),
  // Google base URLs, overridden only by the e2e suite's fake Google (refused on https).
  GOOGLE_OAUTH_URL: optional(z.url()),
  GOOGLE_TOKEN_URL: optional(z.url()),
  GOOGLE_HEALTH_API_URL: optional(z.url()),
  // "1" keeps the background job tick off (tests, e2e, one-off scripts).
  DISABLE_JOBS: optional(z.enum(['0', '1'])),
});

export type Env = z.infer<typeof schema>;

/** Every variable the app reads (deploy-env.test.ts checks the VM's compose passes them). */
export const ENV_KEYS = Object.keys(schema.shape) as (keyof Env)[];

const GOOGLE_URL_VARS = ['GOOGLE_OAUTH_URL', 'GOOGLE_TOKEN_URL', 'GOOGLE_HEALTH_API_URL'] as const;

export class EnvError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid environment:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvError';
  }
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  const e = result.data;
  if ((e.GOOGLE_CLIENT_ID == null) !== (e.GOOGLE_CLIENT_SECRET == null)) {
    throw new EnvError(['GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together']);
  }
  const healthSet = [e.GOOGLE_HEALTH_CLIENT_ID, e.GOOGLE_HEALTH_CLIENT_SECRET, e.TOKEN_ENC_KEY];
  if (healthSet.some((v) => v != null) && healthSet.some((v) => v == null)) {
    throw new EnvError([
      'GOOGLE_HEALTH_CLIENT_ID, GOOGLE_HEALTH_CLIENT_SECRET and TOKEN_ENC_KEY must be set together',
    ]);
  }
  // A public (https) origin is production: email must really go out, and the dev outbox,
  // which serves every reset link to anyone who asks, must never be on.
  if (new URL(e.BETTER_AUTH_URL).protocol === 'https:') {
    const problems: string[] = [];
    if (e.RESEND_API_KEY == null)
      problems.push('RESEND_API_KEY is required when BETTER_AUTH_URL is https');
    if (e.EMAIL_FROM == null) problems.push('EMAIL_FROM is required when BETTER_AUTH_URL is https');
    if (e.ENABLE_DEV_OUTBOX === '1')
      problems.push('ENABLE_DEV_OUTBOX must not be on when BETTER_AUTH_URL is https');
    for (const name of GOOGLE_URL_VARS) {
      if (e[name] != null) problems.push(`${name} must not be set when BETTER_AUTH_URL is https`);
    }
    if (problems.length) throw new EnvError(problems);
  }
  return e;
}

/** Google's real endpoints, used unless the env overrides them (e2e only). */
export const GOOGLE_URL_DEFAULTS = {
  oauth: 'https://accounts.google.com',
  token: 'https://oauth2.googleapis.com',
  healthApi: 'https://health.googleapis.com',
} as const;

/** The Google base URLs to call (no trailing slash): the env's overrides or the defaults. */
export function googleUrls(e: Env): { oauth: string; token: string; healthApi: string } {
  const strip = (u: string) => u.replace(/\/+$/, '');
  return {
    oauth: strip(e.GOOGLE_OAUTH_URL ?? GOOGLE_URL_DEFAULTS.oauth),
    token: strip(e.GOOGLE_TOKEN_URL ?? GOOGLE_URL_DEFAULTS.token),
    healthApi: strip(e.GOOGLE_HEALTH_API_URL ?? GOOGLE_URL_DEFAULTS.healthApi),
  };
}

export function features(e: Env) {
  return {
    googleSignIn: e.GOOGLE_CLIENT_ID != null && e.GOOGLE_CLIENT_SECRET != null,
    resend: e.RESEND_API_KEY != null,
    health:
      e.GOOGLE_HEALTH_CLIENT_ID != null &&
      e.GOOGLE_HEALTH_CLIENT_SECRET != null &&
      e.TOKEN_ENC_KEY != null,
    devOutbox: e.ENABLE_DEV_OUTBOX === '1' && e.RESEND_API_KEY == null,
    contact: contactEmail(e) != null,
  };
}

const isEmail = (s: string) => z.email().safeParse(s).success;

/**
 * The address /privacy and /terms give: CONTACT_EMAIL, else FITBIT_ACCESS_CONTACT when it is an
 * email (it may be other text, such as a name or a URL), else null.
 */
export function contactEmail(e: Env = env): string | null {
  if (e.CONTACT_EMAIL) return e.CONTACT_EMAIL;
  const fitbit = e.FITBIT_ACCESS_CONTACT?.trim();
  return fitbit && isEmail(fitbit) ? fitbit : null;
}

/** Things worth fixing that do not stop the app: logged once at start-up. */
export function startupWarnings(e: Env): string[] {
  const warnings: string[] = [];
  if (new URL(e.BETTER_AUTH_URL).protocol === 'https:' && contactEmail(e) == null) {
    warnings.push(
      'no contact address: set CONTACT_EMAIL (or an email in FITBIT_ACCESS_CONTACT); /privacy and /terms show none',
    );
  }
  return warnings;
}

let cached: Env | undefined;

function load(): Env {
  if (!cached) {
    try {
      cached = parseEnv(process.env);
    } catch (err) {
      if (err instanceof EnvError) console.error(`[env] ${err.message}`);
      throw err;
    }
    const f = features(cached);
    const on = (b: boolean) => (b ? 'on' : 'off');
    console.log(
      `[env] Google sign-in ${on(f.googleSignIn)}, Resend ${on(f.resend)}, Health API ${on(f.health)}, ` +
        `contact address ${on(f.contact)}` +
        (f.devOutbox ? ', dev outbox on (/api/dev/outbox)' : ''),
    );
    for (const w of startupWarnings(cached)) console.warn(`[env] ${w}`);
  }
  return cached;
}

/**
 * Typed env, parsed once at first property access (not at import), so `next build` needs
 * no real secrets or DB. A bad env throws a readable EnvError on first use, and the app's
 * start-up (the first request that touches env) fails fast with the list of problems.
 */
export const env: Env = new Proxy({} as Env, {
  get: (_t, prop) => Reflect.get(load(), prop),
  has: (_t, prop) => Reflect.has(load(), prop),
  ownKeys: () => Reflect.ownKeys(load()),
  getOwnPropertyDescriptor: (_t, prop) => Reflect.getOwnPropertyDescriptor(load(), prop),
});
