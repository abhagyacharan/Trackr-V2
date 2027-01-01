import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  latestEmail,
  newCredentials,
  prepareContext,
  signUpOnboarded,
  signUpViaApi,
} from './helpers';

test.describe('auth screens 0a-0g', () => {
  test('sign up by email lands on onboarding (0h) and sends a verification email', async ({
    page,
    baseURL,
  }) => {
    await prepareContext(page.context(), baseURL!);
    const { email, password } = newCredentials();
    await page.goto('/signup');
    await page.getByLabel('Email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/onboarding\/hi/);
    await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
    await page.getByRole('link', { name: 'Set up my training' }).click();
    await expect(page).toHaveURL(/\/onboarding\/about/);
    const mail = await latestEmail(page, email);
    expect(mail.links.some((l) => l.includes('/api/auth/verify-email'))).toBe(true);
  });

  test('email taken shows on 0b', async ({ page, baseURL, browser }) => {
    const creds = await signUpViaApi(page, baseURL!);
    const ctx = await browser.newContext();
    await prepareContext(ctx, baseURL!);
    const other = await ctx.newPage();
    await other.goto(`${baseURL}/signup`);
    await other.getByLabel('Email').fill(creds.email);
    await other.locator('#password').fill(newCredentials().password);
    await other.getByRole('button', { name: 'Create account' }).click();
    await expect(other.getByText('An account with this email exists')).toBeVisible();
    await expect(other.getByRole('link', { name: 'Reset password' })).toBeVisible();
    await ctx.close();
  });

  test('a wrong password shows 0d error and keeps the email', async ({
    page,
    baseURL,
    browser,
  }) => {
    const creds = await signUpViaApi(page, baseURL!);
    const ctx = await browser.newContext();
    await prepareContext(ctx, baseURL!);
    const other = await ctx.newPage();
    await other.goto(`${baseURL}/signin`);
    await other.getByLabel('Email').fill(creds.email);
    await other.locator('#password').fill('not-the-password-123');
    await other.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(other.getByText('Email or password is wrong')).toBeVisible();
    await expect(other.getByLabel('Email')).toHaveValue(creds.email);
    await ctx.close();
  });

  test('forgot password shows 0c with the address, then reset signs in with the new password', async ({
    page,
    baseURL,
    browser,
  }) => {
    const creds = await signUpOnboarded(page, baseURL!);
    const ctx = await browser.newContext();
    await prepareContext(ctx, baseURL!);
    const p = await ctx.newPage();
    await p.goto(`${baseURL}/forgot`);
    await p.getByLabel('Email').fill(creds.email);
    await p.getByRole('button', { name: 'Send link' }).click();
    await expect(p.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(p.getByText(creds.email)).toBeVisible();
    await expect(p.getByRole('button', { name: /Resend in \d+ s/ })).toBeDisabled();

    const mail = await latestEmail(p, creds.email);
    const link = mail.links.find((l) => l.includes('/reset-password/'))!;
    expect(link).toBeTruthy();
    await p.goto(link);
    await expect(p).toHaveURL(/\/reset\?token=/);
    await expect(p.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    const fresh = newCredentials().password;
    await p.getByLabel('New password').fill(fresh);
    await p.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(p).toHaveURL(/\/today/);
    await ctx.close();

    // The old password no longer signs in; the new one does.
    const ctx2 = await browser.newContext();
    await prepareContext(ctx2, baseURL!);
    const r = ctx2.request;
    const old = await r.post(`${baseURL}/api/auth/sign-in/email`, {
      headers: { origin: baseURL! },
      data: { email: creds.email, password: creds.password },
    });
    expect(old.ok()).toBe(false);
    const now = await r.post(`${baseURL}/api/auth/sign-in/email`, {
      headers: { origin: baseURL! },
      data: { email: creds.email, password: fresh },
    });
    expect(now.ok()).toBe(true);
    await ctx2.close();
  });

  test('an invalid reset link shows the expired state', async ({ page }) => {
    await page.goto('/reset?error=INVALID_TOKEN');
    await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Send a new link' })).toBeVisible();
  });

  test('the verification link lands on 0g verified', async ({ page, baseURL }) => {
    const creds = await signUpViaApi(page, baseURL!);
    const mail = await latestEmail(page, creds.email);
    const link = mail.links.find((l) => l.includes('/api/auth/verify-email'))!;
    await page.goto(link);
    await expect(page).toHaveURL(/\/verify/);
    await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
    await expect(page.getByText(creds.email)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue to Today' })).toBeVisible();
  });

  test('sign-in honours ?next', async ({ page, baseURL, browser }) => {
    const creds = await signUpOnboarded(page, baseURL!);
    const ctx = await browser.newContext();
    await prepareContext(ctx, baseURL!);
    const p = await ctx.newPage();
    await p.goto(`${baseURL}/signin?next=/settings`);
    await p.getByLabel('Email').fill(creds.email);
    await p.locator('#password').fill(creds.password);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(p).toHaveURL(/\/settings$/);
    await ctx.close();
  });

  test('a next that leaves the site is ignored', async ({ page, baseURL, browser }) => {
    const creds = await signUpOnboarded(page, baseURL!);
    const ctx = await browser.newContext();
    await prepareContext(ctx, baseURL!);
    const p = await ctx.newPage();
    await p.goto(`${baseURL}/signin?next=//evil.example`);
    await p.getByLabel('Email').fill(creds.email);
    await p.locator('#password').fill(creds.password);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(p).toHaveURL(/\/today/);
    await ctx.close();
  });

  test('0a Home without Google makes email the primary action', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Log the number you beat' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign up with email' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);
  });

  test('0a Home keeps ?next=, drops an unsafe one, and says a cancelled Google sign-in once', async ({
    page,
    context,
  }) => {
    await page.goto('/?next=%2Fsettings&error=access_denied');
    await expect(
      page.getByRole('alert').filter({ hasText: 'Google sign-in was cancelled' }),
    ).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Sign up with email' })).toHaveAttribute(
      'href',
      '/signup?next=%2Fsettings',
    );
    await expect(page.locator('.hero').getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/signin?next=%2Fsettings',
    );
    // The time zone goes with a sign-up started here (Google's new-account hook reads it).
    await expect
      .poll(async () => (await context.cookies()).find((c) => c.name === 'trackr_tz')?.value)
      .toBeTruthy();

    await page.goto('/?next=%2F%2Fevil.example');
    await expect(page.getByRole('link', { name: 'Sign up with email' })).not.toHaveAttribute(
      'href',
      /evil/,
    );
  });

  test('0a Home: pick a lift and log it, by the app’s rules', async ({ page }) => {
    await page.goto('/?gl=0');
    const sheet = page.locator('.sheet');
    const signal = page.getByRole('switch', { name: 'Gym signal' });
    await expect(page.getByRole('heading', { name: /Pick the day/ })).toBeVisible();
    await sheet.getByRole('radio', { name: 'Pull' }).click();
    await expect(sheet.getByRole('button', { name: /Barbell row/ })).toBeVisible();
    await sheet.getByRole('radio', { name: 'Push' }).click();
    await sheet.getByRole('button', { name: /Bench press/ }).click();
    await expect(page.getByRole('heading', { name: /Two taps/ })).toBeVisible();
    await sheet.getByRole('button', { name: 'Log set' }).click();
    await expect(sheet.getByRole('button', { name: '62.5 × 5', exact: true })).toBeVisible();
    await sheet.getByRole('button', { name: '2.5 kg more' }).click();
    await signal.click();
    await sheet.getByRole('button', { name: 'Log set' }).click();
    await expect(sheet.getByRole('button', { name: '65 × 5, PR, waiting to sync' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /No signal/ })).toBeVisible();
    await signal.click();
    await expect(sheet.getByRole('button', { name: '65 × 5, PR', exact: true })).toBeVisible();
    // beaten again: the new set takes the PR, the old one gives it up
    await sheet.getByRole('button', { name: '2.5 kg more' }).click();
    await sheet.getByRole('button', { name: 'Log set' }).click();
    await expect(sheet.getByRole('button', { name: '67.5 × 5, PR', exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: '65 × 5', exact: true })).toBeVisible();
    await sheet.getByRole('button', { name: 'Back to Push' }).click();
    await expect(sheet.getByRole('button', { name: /Bench press/ })).toBeFocused();
  });

  test('0a Home: the week moves its split along, and Your data is one screen', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 650 });
    await page.goto('/?gl=0');
    const days = page.getByRole('group', { name: 'Days you train this week' });
    const split = () => days.locator('b').allTextContents();
    await days.scrollIntoViewIfNeeded();
    await expect.poll(split).toEqual(['Push', 'Pull', 'Legs', 'Rest', 'Upper', 'Lower', 'Rest']);
    await expect(page.locator('#streak')).toContainText('5 of 5 this week');
    // miss Tuesday: Wednesday takes its workout; train Thursday instead and the plate is full
    await days.getByRole('button', { name: /Tue/ }).click();
    expect(await split()).toEqual(['Push', 'Rest', 'Pull', 'Rest', 'Legs', 'Upper', 'Rest']);
    await expect(page.locator('#streak')).toContainText('4 of 5 this week');
    await days.getByRole('button', { name: /Thu/ }).click();
    await expect(page.locator('#streak')).toContainText('The week counts and the plate is full.');

    await page.goto('/?gl=0#yours');
    await expect(page.getByRole('heading', { name: 'Your data. Your call.' })).toBeInViewport({
      ratio: 1,
    });
    for (const tile of await page.locator('.tile').all())
      await expect(tile).toBeInViewport({ ratio: 1 });
  });

  test('0a Home with the 3D stage: scrolling loads the bar', async ({ page }) => {
    test.slow(); // drawn in software where there is no graphics card
    await page.setViewportSize({ width: 1100, height: 640 });
    await page.goto('/?gl=1');
    await expect(page.locator('html')).toHaveAttribute('data-stage', 'on', { timeout: 60_000 });
    const kg = (i: number) => page.locator(`[data-kg="${i}"]`);
    await expect(kg(0)).toHaveText('20');
    const to = (selector: string, screens: number) =>
      page.evaluate(
        ([s, n]) => {
          const top = document.querySelector(s)!.getBoundingClientRect().top;
          window.scrollTo({ top: top + window.scrollY + n * window.innerHeight });
        },
        [selector, screens] as const,
      );
    await to('[data-runway="0"]', 0.5);
    await expect(kg(0)).toHaveText('50', { timeout: 30_000 });
    // PRs starts at the first set, before anything turns red
    await to('.climb', 0.05);
    await expect(page.locator('.nav').getByRole('link', { name: 'PRs' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await to('[data-runway="3"]', 0.5);
    await expect(kg(3)).toHaveText('160', { timeout: 30_000 });
  });

  test('0a Home on a phone: nothing overflows and Start free lands on the sign-up buttons', async ({
    page,
  }) => {
    for (const size of [
      { width: 360, height: 640 },
      { width: 384, height: 735 },
    ]) {
      await page.setViewportSize(size);
      await page.goto('/');
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(wide).toBeLessThanOrEqual(0);
      const start = page.locator('.hero').getByRole('link', { name: 'Start free' });
      await expect(start).toBeInViewport({ ratio: 1 });
      await start.click();
      await expect(page.getByRole('link', { name: 'Sign up with email' })).toBeInViewport();
    }
  });

  test('the time zone cookie is set by the auth pages', async ({ page, context }) => {
    await page.goto('/signup');
    await expect
      .poll(async () => (await context.cookies()).find((c) => c.name === 'trackr_tz')?.value)
      .toBeTruthy();
  });

  for (const scheme of ['dark', 'light'] as const) {
    for (const path of ['/', '/signup', '/signin']) {
      test(`axe: ${path} in ${scheme}`, async ({ page }) => {
        // Reduced motion: 0a Home stands still, every section on its own colour; with the 3D stage
        // the colour is on a canvas axe cannot read.
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
        const results = await new AxeBuilder({ page }).analyze();
        const bad = results.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      });
    }
  }
});

test('0g never says confirmed to a signed-in account that is not verified', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/verify');
  await expect(page.getByRole('heading', { name: 'This link has expired' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send a new link' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toHaveCount(0);
});
