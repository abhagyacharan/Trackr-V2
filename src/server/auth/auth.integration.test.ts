import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAuthError } from '@/lib/auth-errors';
import { db } from '@/server/db';
import { account, profile, user } from '@/server/db/schema';
import { clearOutbox, getOutbox } from '@/server/email';
import {
  appUrl,
  authFetch,
  cleanup,
  cookiesFrom,
  getSession,
  newEmail,
  newIp,
  signUp,
} from '../../../tests/setup/auth-kit';
import { hibpCalls } from '../../../tests/setup/hibp-stub';

const userIds: string[] = [];
const ips: string[] = [];
const emails: string[] = [];

const ip = () => {
  const v = newIp();
  ips.push(v);
  return v;
};
const email = () => {
  const v = newEmail();
  emails.push(v);
  return v;
};
const track = (id: string | undefined) => {
  if (id) userIds.push(id);
  return id;
};

async function errorOf(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { code?: string };
  return toAuthError({ status: res.status, code: body.code });
}

// Every console line printed during these tests, to prove no email address is logged.
const printed: string[] = [];
beforeAll(() => {
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      printed.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '));
    });
  }
});
beforeEach(() => clearOutbox());
afterEach(async () => {
  await cleanup(userIds.splice(0), ips.splice(0));
});
afterAll(() => {
  vi.restoreAllMocks();
  const leaked = printed.filter((line) => emails.some((e) => line.includes(e)));
  expect(leaked).toEqual([]);
});

describe('sign-up', () => {
  it('creates the user and a profile with the time zone from the trackr_tz cookie', async () => {
    const e = email();
    const { res, cookie, userId } = await signUp({ email: e, ip: ip(), tz: 'Europe/London' });
    track(userId);
    expect(res.status).toBe(200);
    expect(cookie).toContain('better-auth.session_token=');

    const [row] = await db.select().from(profile).where(eq(profile.userId, userId!));
    expect(row).toMatchObject({
      userId,
      timeZone: 'Europe/London',
      units: 'kg',
      onboardingStep: 1,
      plan: 'free',
      daysPerWeek: null,
    });
    const session = await getSession(cookie, ip());
    expect(session?.user.id).toBe(userId);
    expect(session?.user.emailVerified).toBe(false);
  });

  it('uses UTC when the cookie is not a real time zone, or missing', async () => {
    const a = await signUp({ email: email(), ip: ip(), tz: 'Mars%2FOlympus' });
    const b = await signUp({ email: email(), ip: ip() });
    track(a.userId);
    track(b.userId);
    const rows = await db.select({ id: profile.userId, tz: profile.timeZone }).from(profile);
    expect(rows.find((r) => r.id === a.userId)?.tz).toBe('UTC');
    expect(rows.find((r) => r.id === b.userId)?.tz).toBe('UTC');
  });

  it('stores the password as an argon2id hash', async () => {
    const { userId } = await signUp({ email: email(), ip: ip() });
    track(userId);
    const [row] = await db
      .select({ password: account.password })
      .from(account)
      .where(and(eq(account.userId, userId!), eq(account.providerId, 'credential')));
    expect(row.password?.startsWith('$argon2id$')).toBe(true);
  });

  it('answers EMAIL_TAKEN for an address that already has an account', async () => {
    const e = email();
    track((await signUp({ email: e, ip: ip() })).userId);
    const again = await signUp({ email: e.toUpperCase(), ip: ip() });
    expect(again.res.status).toBe(422);
    expect((await errorOf(again.res)).code).toBe('EMAIL_TAKEN');
    const users = await db.select().from(user).where(eq(user.email, e));
    expect(users).toHaveLength(1);
  });

  it('refuses a password under 10 characters with WEAK_PASSWORD', async () => {
    const { res } = await signUp({ email: email(), ip: ip(), password: 'bench60kg' });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('WEAK_PASSWORD');
  });

  it('refuses a breached password with BREACHED_PASSWORD, sending only a hash prefix', async () => {
    hibpCalls.length = 0;
    const { res } = await signUp({ email: email(), ip: ip(), password: 'password1234' });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('BREACHED_PASSWORD');
    expect(hibpCalls).toHaveLength(1);
    expect(hibpCalls[0]).toMatch(/^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
  });
});

describe('sign-in rate limit', () => {
  it('slows sign-in after 5 tries a minute from one address', async () => {
    const e = email();
    const from = ip();
    track((await signUp({ email: e, ip: ip() })).userId);

    for (let i = 0; i < 5; i++) {
      const res = await authFetch('/sign-in/email', {
        ip: from,
        body: { email: e, password: `wrong-password-${i}` },
      });
      expect(res.status).toBe(401);
      expect((await errorOf(res)).code).toBe('INVALID_CREDENTIALS');
    }
    const sixth = await authFetch('/sign-in/email', {
      ip: from,
      body: { email: e, password: 'liftheavy2026' },
    });
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers.get('x-retry-after'))).toBeGreaterThan(0);
    expect((await errorOf(sixth)).code).toBe('RATE_LIMITED');

    // Another address is not slowed.
    const other = await authFetch('/sign-in/email', {
      ip: ip(),
      body: { email: e, password: 'liftheavy2026' },
    });
    expect(other.status).toBe(200);
  });

  it('gives the same answer for an unknown email as for a wrong password', async () => {
    const res = await authFetch('/sign-in/email', {
      ip: ip(),
      body: { email: newEmail(), password: 'liftheavy2026' },
    });
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('INVALID_CREDENTIALS');
  });
});

describe('email verification', () => {
  it('sends a link on sign-up that marks the email verified', async () => {
    const e = email();
    const { userId, cookie } = await signUp({ email: e, ip: ip() });
    track(userId);

    const mail = getOutbox().find((m) => m.to === e);
    expect(mail?.subject).toBe('Confirm your email for Trackr');
    const link = mail!.text.match(/https?:\/\/\S+/)![0];
    expect(link.startsWith(`${appUrl()}/api/auth/verify-email?token=`)).toBe(true);
    expect(new URL(link).searchParams.get('callbackURL')).toBe('/verify');

    const res = await authFetch(link, { method: 'GET', ip: ip(), cookie });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/verify');

    const [row] = await db.select().from(user).where(eq(user.id, userId!));
    expect(row.emailVerified).toBe(true);
    expect((await getSession(cookie, ip()))?.user.emailVerified).toBe(true);
  });

  it('sends a bad token to /verify with an error code', async () => {
    const res = await authFetch(
      `${appUrl()}/api/auth/verify-email?token=not-a-token&callbackURL=%2Fverify`,
      { method: 'GET', ip: ip() },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/verify?error=INVALID_TOKEN');
  });
});

describe('password reset', () => {
  it('works once from the emailed link, signs out other sessions and signs this one in', async () => {
    const e = email();
    const first = await signUp({ email: e, ip: ip() });
    track(first.userId);
    const phone = first.cookie;
    const laptopRes = await authFetch('/sign-in/email', {
      ip: ip(),
      body: { email: e, password: 'liftheavy2026' },
    });
    const laptop = cookiesFrom(laptopRes);
    expect((await getSession(laptop, ip()))?.user.id).toBe(first.userId);

    clearOutbox();
    const ask = await authFetch('/request-password-reset', { ip: ip(), body: { email: e } });
    expect(ask.status).toBe(200);
    const mail = getOutbox().find((m) => m.to === e);
    expect(mail?.subject).toBe('Choose a new password for Trackr');
    const link = mail!.text.match(/https?:\/\/\S+/)![0];
    expect(link.startsWith(`${appUrl()}/api/auth/reset-password/`)).toBe(true);

    // Better Auth checks the token and hands it to /reset.
    const landing = await authFetch(link, { method: 'GET', ip: ip() });
    expect(landing.status).toBe(302);
    const location = new URL(landing.headers.get('location')!, appUrl());
    expect(location.pathname).toBe('/reset');
    const token = location.searchParams.get('token')!;
    expect(token).toBeTruthy();

    const reset = await authFetch('/reset-password', {
      ip: ip(),
      body: { token, newPassword: 'heavierlifts2027' },
    });
    expect(reset.status).toBe(200);
    const fresh = cookiesFrom(reset);
    expect(fresh).toContain('better-auth.session_token=');
    expect((await getSession(fresh, ip()))?.user.id).toBe(first.userId);
    expect(await getSession(phone, ip())).toBeNull();
    expect(await getSession(laptop, ip())).toBeNull();

    // The link is single use.
    const again = await authFetch('/reset-password', {
      ip: ip(),
      body: { token, newPassword: 'evenheavier2028' },
    });
    expect(again.status).toBe(400);
    expect((await errorOf(again)).code).toBe('TOKEN_EXPIRED');
    const relanding = await authFetch(link, { method: 'GET', ip: ip() });
    expect(relanding.headers.get('location')).toBe(`${appUrl()}/reset?error=INVALID_TOKEN`);

    // Only the new password signs in.
    const oldPw = await authFetch('/sign-in/email', {
      ip: ip(),
      body: { email: e, password: 'liftheavy2026' },
    });
    expect(oldPw.status).toBe(401);
    const newPw = await authFetch('/sign-in/email', {
      ip: ip(),
      body: { email: e, password: 'heavierlifts2027' },
    });
    expect(newPw.status).toBe(200);
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const res = await authFetch('/request-password-reset', {
      ip: ip(),
      body: { email: newEmail() },
    });
    expect(res.status).toBe(200);
    expect(getOutbox()).toEqual([]);
  });

  it('limits reset requests to 3 an hour from one address', async () => {
    const from = ip();
    for (let i = 0; i < 3; i++) {
      const res = await authFetch('/request-password-reset', {
        ip: from,
        body: { email: newEmail() },
      });
      expect(res.status).toBe(200);
    }
    const fourth = await authFetch('/request-password-reset', {
      ip: from,
      body: { email: newEmail() },
    });
    expect(fourth.status).toBe(429);
  });

  it('refuses a breached new password', async () => {
    const e = email();
    track((await signUp({ email: e, ip: ip() })).userId);
    clearOutbox();
    await authFetch('/request-password-reset', { ip: ip(), body: { email: e } });
    const link = getOutbox()[0].text.match(/https?:\/\/\S+/)![0];
    const landing = await authFetch(link, { method: 'GET', ip: ip() });
    const token = new URL(landing.headers.get('location')!, appUrl()).searchParams.get('token')!;
    const res = await authFetch('/reset-password', {
      ip: ip(),
      body: { token, newPassword: 'qwerty12345' },
    });
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('BREACHED_PASSWORD');
  });
});
