import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * A set logged with no signal (spec m1-core-loop §6): it shows at once with the waiting mark
 * and "1 waiting to sync", syncs when the network is back, and is still there after a reload.
 * The account is signed up and onboarded with Push / Pull / Legs.
 */
async function setUp(page: Page, baseURL: string) {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL, { split: /Push \/ Pull \/ Legs/ });
}

test('a set logged offline waits, syncs when back online, and survives a reload', async ({
  page,
  context,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/today');
  await expect(
    page.getByRole('heading', { level: 1, name: /push/i }).locator('visible=true'),
  ).toBeVisible();

  await context.setOffline(true);
  const bar = page.getByRole('status').filter({ hasText: 'Offline' });
  await expect(bar).toBeVisible();

  // On Today the + opens 1d in place, with no request to the server.
  await (
    info.project.name === 'phone'
      ? page.getByRole('link', { name: 'Log an exercise' })
      : page.getByRole('button', { name: 'Log an exercise' })
  ).click();
  const add = page.getByRole('dialog', { name: 'Log an exercise' });
  await add.getByRole('combobox', { name: 'Search exercises' }).fill('Bench press');
  await add
    .getByRole('option')
    .filter({ has: page.getByText('Bench press', { exact: true }) })
    .click();

  const log = page.getByRole('dialog', { name: 'Bench press' });
  await log.getByRole('textbox', { name: /^Weight/ }).fill('60');
  await log.getByRole('textbox', { name: 'Reps' }).fill('5');
  await log.getByRole('button', { name: 'Log set' }).click();
  // The first day's best set is a PR (M5), so the only set of a new exercise previews one.
  await expect(log.getByRole('button', { name: '60 × 5, PR, waiting to sync' })).toBeVisible();
  await expect(log.getByText("Today's sets · 1 waiting to sync")).toBeVisible();

  if (info.project.name === 'phone') await log.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Escape');
  await expect(bar).toContainText('1 set waiting to sync');
  const row = page.getByRole('listitem').filter({ hasText: 'Bench press' });
  await expect(row).toContainText('waiting to sync');

  await context.setOffline(false);
  await expect(bar).toBeHidden();
  await expect(row).not.toContainText('waiting to sync', { timeout: 15_000 });
  await expect(row).toContainText('60 × 5');

  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'Bench press' })).toContainText(
    '60 × 5',
  );
});

test('offline, the island’s + on another tab opens Today with Log an exercise', async ({
  page,
  context,
  baseURL,
}, info) => {
  test.skip(info.project.name !== 'phone', 'the + is on the phone island');
  await setUp(page, baseURL!);
  await page.goto('/today');
  // The worker controls the page and keeps the tab roots (the provider warms them on load).
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
    timeout: 15_000,
  });
  await page.waitForFunction(async () => {
    const cache = await caches.open('trackr-pages');
    const hits = await Promise.all(
      ['/today', '/progress'].map((u) => cache.match(u, { ignoreVary: true })),
    );
    return hits.every(Boolean);
  });
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('link', { name: 'Log an exercise' }).click();
  await expect(page.getByRole('dialog', { name: 'Log an exercise' })).toBeVisible();
});
