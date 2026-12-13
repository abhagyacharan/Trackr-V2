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
  BACKUP_AGE_RECIPIENT: optional(z.string()),
  // "1" exposes GET /api/dev/outbox (dev and e2e only); ignored while RESEND_API_KEY is set.
  ENABLE_DEV_OUTBOX: optional(z.enum(['0', '1'])),
});

export type Env = z.infer<typeof schema>;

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
    if (problems.length) throw new EnvError(problems);
  }
  return e;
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
  };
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
      `[env] Google sign-in ${on(f.googleSignIn)}, Resend ${on(f.resend)}, Health API ${on(f.health)}` +
        (f.devOutbox ? ', dev outbox on (/api/dev/outbox)' : ''),
    );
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
