import { expect, test } from '@playwright/test';

test('home page loads with the wordmark', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'TRACKR' })).toBeVisible();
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
