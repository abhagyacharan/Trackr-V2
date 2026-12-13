import { randomInt, randomUUID } from 'node:crypto';
import type { BrowserContext, Page } from '@playwright/test';

/**
 * Shared e2e helpers (owned by the orchestrator; wp4 and wp5 use them, neither edits them).
 *
 * Rate limits are per client IP (Better Auth reads `cf-connecting-ip`, then `x-forwarded-for`),
 * and every test runs from 127.0.0.1, so each test gets its own fake IP or sign-up would hit
 * the 5-per-minute limit across the suite.
 */
export function uniqueIp(): string {
  return `10.${randomInt(0, 256)}.${randomInt(0, 256)}.${randomInt(1, 255)}`;
}

/** A fresh address and a strong, unbreached password (the e2e server calls Have I Been Pwned for real). */
export function newCredentials() {
  const id = randomUUID().slice(0, 8);
  return { email: `e2e-${id}@example.test`, password: `Plate-${randomUUID()}` };
}

/** Give the context its own client IP and a time zone cookie, before the first request. */
export async function prepareContext(
  context: BrowserContext,
  baseURL: string,
  timeZone = 'Europe/London',
) {
  const ip = uniqueIp();
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
  await context.addCookies([{ name: 'trackr_tz', value: timeZone, url: baseURL }]);
  return ip;
}

/**
 * Make an email account through the API and leave the page's context signed in.
 * For tests that are not about the sign-up screen itself.
 */
export async function signUpViaApi(page: Page, baseURL: string) {
  await prepareContext(page.context(), baseURL);
  const creds = newCredentials();
  const res = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin: baseURL },
    data: { email: creds.email, password: creds.password, name: creds.email.split('@')[0] },
  });
  if (!res.ok()) throw new Error(`sign-up failed: ${res.status()} ${await res.text()}`);
  return creds;
}

/** The newest email sent to `to`, from the dev outbox (ENABLE_DEV_OUTBOX=1 in the e2e server). */
export async function latestEmail(page: Page, to: string) {
  const res = await page.request.get(`/api/dev/outbox?to=${encodeURIComponent(to)}`);
  const body = (await res.json()) as {
    ok: boolean;
    data: { to: string; subject: string; text: string; links: string[] }[];
  };
  if (!body.ok || body.data.length === 0) throw new Error('no email in the outbox');
  return body.data[0];
}
