import { expect, test } from '@playwright/test';
import { latestEmail, signUpViaApi } from './helpers';

test('home page loads with the welcome screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Log the number you beat' })).toBeVisible();
});

test('health endpoint answers', async ({ request }) => {
  const res = await request.get('/api/health');
  expect([200, 503]).toContain(res.status());
  expect(await res.json()).toHaveProperty('version');
});

test('theme follows the system setting, dark by default', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(20, 19, 18)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(232, 230, 225)');
});

test('the e2e sign-up helper leaves the context signed in', async ({ page, baseURL }) => {
  const { email } = await signUpViaApi(page, baseURL!);
  const session = await page.request.get('/api/auth/get-session');
  expect((await session.json()).user.email).toBe(email);
  const mail = await latestEmail(page, email);
  expect(mail.links.some((l) => l.includes('/api/auth/verify-email'))).toBe(true);
});
