import { expect, test } from '@playwright/test';
import { completeOnboarding, latestEmail, newCredentials, prepareContext } from './helpers';

/**
 * The M0 exit path through every package, only through the UI:
 * 0a → 0b sign up → 0h to 0k onboarding → 1a (verify banner) → verify link → 0g → 1a without the banner
 * → Settings → Sign out → 0a → 0d sign in → 1a.
 */
test('M0: sign up, verify, sign out and sign in again, all from the screens', async ({
  page,
  baseURL,
}) => {
  await prepareContext(page.context(), baseURL!);
  const { email, password } = newCredentials();

  await page.goto('/');
  await page.getByRole('link', { name: /sign up with email/i }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel('Email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/onboarding\/hi$/);
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await page.getByRole('link', { name: 'Set up my training' }).click();
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  await completeOnboarding(page);
  await expect(page.getByText('Confirm your email')).toBeVisible();

  const mail = await latestEmail(page, email);
  const verifyLink = mail.links.find((l) => l.includes('/api/auth/verify-email'));
  expect(verifyLink).toBeTruthy();
  await page.goto(verifyLink!);
  await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
  await page.getByRole('link', { name: 'Continue to Today' }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByText('Confirm your email')).toHaveCount(0);

  await page
    .getByRole('navigation', { name: 'Main' })
    .locator('visible=true')
    .getByRole('link', { name: 'Settings' })
    .click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/today');
  await expect(page).toHaveURL(/\/signin\?next=%2Ftoday/);
  await page.getByLabel('Email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(
    page
      .getByText(/^Day 1 of \d+$/)
      .locator('visible=true')
      .first(),
  ).toBeVisible();
});
