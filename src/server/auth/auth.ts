import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { haveIBeenPwned } from 'better-auth/plugins';
import { db } from '../db';
import * as schema from '../db/schema';
import { ensureProfile } from '../data/profile';
import { sendEmail } from '../email';
import { resetPasswordMessage, verifyEmailMessage } from '../email/templates';
import { env, features } from '../env';
import { logAuth } from './logger';
import { hashPassword, verifyPassword } from './password';
import { signInAfterReset } from './sign-in-after-reset';
import { timeZoneFromHeaders } from './tz-cookie';

const HOUR = 60 * 60;

/** Google sign-in is registered only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. */
export function isGoogleEnabled(): boolean {
  return features(env).googleSignIn;
}

function createAuth() {
  const appUrl = env.BETTER_AUTH_URL.replace(/\/$/, '');

  return betterAuth({
    appName: 'Trackr',
    baseURL: appUrl,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
    telemetry: { enabled: false },
    logger: { level: 'warn', log: logAuth },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      autoSignIn: true,
      password: { hash: hashPassword, verify: verifyPassword },
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // Our own link (not the one Better Auth builds from the client's redirectTo): Better Auth
      // checks the token and redirects to /reset?token=… or /reset?error=INVALID_TOKEN.
      sendResetPassword: async ({ user, token }) => {
        const url = `${appUrl}/api/auth/reset-password/${encodeURIComponent(token)}?callbackURL=${encodeURIComponent('/reset')}`;
        await sendEmail({ to: user.email, ...resetPasswordMessage(url) });
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: 24 * HOUR,
      // Better Auth verifies the token, then redirects to /verify (or /verify?error=CODE).
      sendVerificationEmail: async ({ user, token }) => {
        const url = `${appUrl}/api/auth/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent('/verify')}`;
        await sendEmail({ to: user.email, ...verifyEmailMessage(url) });
      },
    },

    socialProviders: isGoogleEnabled()
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
            // Default scopes are exactly openid, email, profile. Do not pull in scopes granted
            // to the same client for other purposes (the Health API connection).
            includeGrantedScopes: false,
            prompt: 'select_account',
          },
        }
      : undefined,

    account: {
      // We never use Google's sign-in tokens, but Better Auth stores them; keep them encrypted.
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        trustedProviders: ['google'],
      },
    },

    // Reset tokens are stored hashed, so a database leak does not hand out reset links.
    verification: { storeIdentifier: 'hashed' },

    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/*': { window: 60, max: 5 },
        '/sign-up/*': { window: 60, max: 5 },
        // Per IP: Better Auth keys rate limits by IP and path, not by the email in the body.
        '/request-password-reset': { window: HOUR, max: 3 },
        // 0c: after a few resends the server refuses more for 15 minutes.
        '/send-verification-email': { window: 15 * 60, max: 3 },
      },
    },

    advanced: {
      // Behind the Cloudflare Tunnel the client address is in CF-Connecting-IP.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'] },
    },

    onAPIError: { errorURL: '/' },

    databaseHooks: {
      user: {
        create: {
          // Runs after the user row commits (Better Auth queues create.after hooks until the
          // transaction ends), so the profile insert is idempotent and getProfile backfills a
          // missing row. A failure here must not fail the sign-up.
          after: async (user, ctx) => {
            const timeZone = timeZoneFromHeaders(ctx?.headers ?? ctx?.request?.headers);
            try {
              await ensureProfile(user.id, { timeZone });
            } catch (err) {
              logAuth('error', 'profile insert after sign-up failed', err);
            }
          },
        },
      },
    },

    plugins: [haveIBeenPwned(), signInAfterReset(), nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __trackrAuth?: Auth };

/**
 * Lazy, like `db` and `env`: importing this module reads no env and opens nothing, so
 * `next build` needs no secrets. The instance is created on first use.
 */
const instance = (): Auth => (globalForAuth.__trackrAuth ??= createAuth());

export const auth: Auth = new Proxy({} as Auth, {
  get(_t, prop) {
    const real = instance();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
  has: (_t, prop) => Reflect.has(instance(), prop),
  // Let tools that copy the export (the Better Auth CLI reads `auth.options`) see the real keys.
  ownKeys: () => Reflect.ownKeys(instance()),
  getOwnPropertyDescriptor: (_t, prop) => {
    const d = Reflect.getOwnPropertyDescriptor(instance(), prop);
    return d && { ...d, configurable: true };
  },
});
