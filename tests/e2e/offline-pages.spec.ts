import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * Tabs open from what the phone already has (prefetched, kept by staleTimes), Settings'
 * sub-pages open offline read-only, and a page never saved opens as 9a's offline page instead
 * of the browser's error (decisions 2026-12-17).
 */
async function setUp(page: Page, baseURL: string) {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL, { split: /Push \/ Pull \/ Legs/ });
}

/** Wait for the worker to control the page, then reload so it keeps the app's pages. */
async function withWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
}

const saved = (page: Page, path: string) =>
  expect
    .poll(() =>
      page.evaluate(async (p) => {
        const cache = await caches.open('trackr-pages');
        return (await cache.match(p, { ignoreVary: true })) !== undefined;
      }, path),
    )
    .toBe(true);

test('a tab opened before opens again with no request to the server', async ({ page, baseURL }) => {
  await setUp(page, baseURL!);
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  // The island prefetches the four tabs when it shows.
  await page.waitForLoadState('networkidle');

  const asked: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (['/today', '/progress'].includes(url.pathname)) asked.push(url.pathname);
  });
  const nav = page.getByRole('navigation', { name: 'Main' }).locator('visible=true');
  await nav.getByRole('link', { name: 'Progress' }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' }).first()).toBeVisible();
  await nav.getByRole('link', { name: 'Today' }).click();
  await expect(page).toHaveURL(/\/today$/);
  expect(asked).toEqual([]);
});

test('offline, Settings’ sub-pages open read-only and an unsaved page is 9a offline', async ({
  page,
  context,
  baseURL,
}) => {
  await setUp(page, baseURL!);
  await page.goto('/settings');
  await withWorker(page);
  await saved(page, '/settings/habits');
  await saved(page, '/settings/exercises');
  await saved(page, '/settings/split');

  await context.setOffline(true);
  try {
    const habits = await page.goto('/settings/habits');
    expect(habits?.fromServiceWorker()).toBe(true);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Habits' }).locator('visible=true'),
    ).toBeVisible();

    const exercises = await page.goto('/settings/exercises');
    expect(exercises?.fromServiceWorker()).toBe(true);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Exercises' }).locator('visible=true'),
    ).toBeVisible();

    // Never saved on this phone: Trackr's own offline page, at the address asked for.
    const unknown = `/settings/split/${randomUUID()}`;
    const res = await page.goto(unknown);
    expect(res?.fromServiceWorker()).toBe(true);
    await expect(page.getByRole('heading', { level: 1, name: "You're offline" })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${unknown}$`));
    const results = await new AxeBuilder({ page }).analyze();
    expect(
      results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    await page.getByRole('link', { name: 'Go to Today' }).click();
    await expect(page).toHaveURL(/\/today$/);
  } finally {
    await context.setOffline(false);
  }
});
