import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * M2 progress (spec m2-progress-habits §4 and §6): log a lift on two days (yesterday through
 * 1b's date chip, then a heavier set today) → 2a lists it under the streak card → 2b shows a
 * two-point chart, best by reps and two history days → yesterday opens 2c → editing a set
 * there changes 2b. An unknown lift id is a real 404 (9a).
 */
async function setUp(page: Page, baseURL: string) {
  // 1f shows once after onboarding on a phone; these tests are not about it.
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL, { split: /Push \/ Pull \/ Legs/ });
}

/** Today and yesterday in the account's time zone (helpers.ts sets Europe/London). */
function londonDates() {
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d);
  const now = new Date();
  return { today: fmt(now), yesterday: fmt(new Date(now.getTime() - 86_400_000)) };
}

async function expectAxeClean(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual(
    [],
  );
}

const phone = (info: TestInfo) => info.project.name === 'phone';

async function closeSheet(page: Page, sheet: Locator, info: TestInfo) {
  if (phone(info)) await sheet.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

/** Bench press: 60 × 5 yesterday (date chip), then 62.5 × 5 today, both synced. */
async function logOnTwoDays(page: Page, info: TestInfo) {
  await page.goto('/today');
  await expect(
    page.getByRole('heading', { level: 1, name: /push/i }).locator('visible=true'),
  ).toBeVisible();
  await (
    phone(info)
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
  await expect(log).toBeVisible();

  const { today, yesterday } = londonDates();
  await log.getByLabel(/^Date:/).fill(yesterday);
  await expect(log.getByText(/^Sets on /)).toBeVisible();
  await log.getByRole('textbox', { name: /^Weight/ }).fill('60');
  await log.getByRole('textbox', { name: 'Reps' }).fill('5');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByRole('button', { name: /^60 × 5(, PR)?$/ })).toBeVisible({
    timeout: 15_000,
  });

  await log.getByLabel(/^Date:/).fill(today);
  await expect(log.getByText("Today's sets")).toBeVisible();
  await log.getByRole('textbox', { name: /^Weight/ }).fill('62.5');
  await log.getByRole('textbox', { name: 'Reps' }).fill('5');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByRole('button', { name: '62.5 × 5, PR' })).toBeVisible({ timeout: 15_000 });
  await closeSheet(page, log, info);
}

for (const scheme of ['dark', 'light'] as const) {
  test(`log on two days → 2a and 2b show it; 2c edits yesterday (${scheme})`, async ({
    page,
    baseURL,
  }, info) => {
    await setUp(page, baseURL!);
    await page.emulateMedia({ colorScheme: scheme });
    await logOnTwoDays(page, info);

    // 2a: the lift under the streak card
    await page.goto('/progress');
    await expect(page.getByTestId('streak-summary').locator('visible=true')).toBeVisible();
    const lifts = page.getByRole('region', { name: 'Lifts' });
    const row = lifts.getByRole('link', { name: /Bench press/ });
    await expect(row).toBeVisible();
    await expect(row).toContainText('PR today');
    await expect(lifts.getByRole('radio', { name: 'A–Z' })).toBeVisible();
    await expectAxeClean(page);

    // 2b
    await row.click();
    await page.waitForURL(/\/progress\/[0-9a-f-]{36}$/);
    const chart = page.locator('svg[data-chart]');
    await expect(chart).toHaveAttribute('data-points', '2');
    const reps = page.getByRole('region', { name: 'Best by reps' });
    await expect(reps).toContainText('5 reps');
    await expect(reps).toContainText('62.5');
    const history = page.getByRole('region', { name: 'History' });
    const days = history.getByRole('listitem');
    await expect(days).toHaveCount(2);
    await expect(days.nth(0)).toContainText('62.5 × 5');
    await expect(days.nth(1)).toContainText('60 × 5');
    await expectAxeClean(page);

    // the chart reads its days from the keyboard too
    await page.getByRole('group', { name: /Best estimated 1RM per day/ }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('[data-tooltip]')).toContainText('62.5 × 5');
    await page.keyboard.press('Escape');

    // 2c: yesterday in the log sheet, locked to that day
    await days.nth(1).getByRole('button').click();
    const day = page.getByRole('dialog', { name: /^Bench press · / });
    await expect(day).toBeVisible();
    await expect(day.getByLabel(/^Date:/)).toHaveCount(0);
    await day.getByRole('button', { name: /^60 × 5/ }).click();
    await expect(day.getByText('Editing 60 × 5')).toBeVisible();
    await day.getByRole('textbox', { name: /^Weight/ }).fill('65');
    await day.getByRole('button', { name: 'Save set' }).click();
    await expect(day.getByRole('button', { name: /^65 × 5(, PR)?$/ })).toBeVisible({
      timeout: 15_000,
    });
    await expectAxeClean(page);
    await closeSheet(page, day, info);

    // 2b recomputed: yesterday's set and the best for 5 reps
    await expect(days.nth(1)).toContainText('65 × 5', { timeout: 15_000 });
    await expect(reps).toContainText('65');
  });
}

test('an unknown lift id answers 404 (9a)', async ({ page, baseURL }) => {
  await setUp(page, baseURL!);
  const res = await page.goto(`/progress/${randomUUID()}`);
  expect(res?.status()).toBe(404);
  await expect(page.getByText(/could not be found|404/i).first()).toBeVisible();
  const bad = await page.goto('/progress/not-a-uuid');
  expect(bad?.status()).toBe(404);
});

test('2a online keeps its lifts’ 2b pages and data, so a lift opens offline', async ({
  page,
  context,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await logOnTwoDays(page, info);
  await page.goto('/progress');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // 2a asks the worker (WARM_PAGES) on each online load with a fresh answer
  await page.reload();
  const row = page
    .getByRole('region', { name: 'Lifts' })
    .getByRole('link', { name: /Bench press/ });
  const href = (await row.getAttribute('href'))!;
  // expect.poll, not waitForFunction: an async predicate's Promise counts as truthy there.
  await expect
    .poll(() =>
      page.evaluate(async (path) => {
        const cache = await caches.open('trackr-pages');
        return (await cache.match(path, { ignoreVary: true })) !== undefined;
      }, href),
    )
    .toBe(true);
  // …and the offline client keeps its data (warmLifts), never having opened 2b online.
  const liftId = href.split('/').pop()!;
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const dbs = await indexedDB.databases();
        const name = dbs.map((d) => d.name).find((n) => n?.startsWith('trackr-offline-'));
        if (!name) return false;
        const db = await new Promise<IDBDatabase>((ok, fail) => {
          const req = indexedDB.open(name);
          req.onsuccess = () => ok(req.result);
          req.onerror = () => fail(req.error);
        });
        try {
          if (!db.objectStoreNames.contains('progress')) return false;
          const rec = await new Promise<unknown>((ok, fail) => {
            const req = db.transaction('progress').objectStore('progress').get(`lift:${id}:3m`);
            req.onsuccess = () => ok(req.result);
            req.onerror = () => fail(req.error);
          });
          return rec !== undefined;
        } finally {
          db.close();
        }
      }, liftId),
    )
    .toBe(true);

  await context.setOffline(true);
  try {
    const res = await page.goto(href);
    expect(res?.fromServiceWorker()).toBe(true);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Bench press' }).locator('visible=true'),
    ).toBeVisible();
    // The data, not only the page: the two-day chart and the best for 5 reps.
    await expect(page.locator('svg[data-chart]')).toHaveAttribute('data-points', '2');
    await expect(page.getByRole('region', { name: 'Best by reps' })).toContainText('62.5');
  } finally {
    await context.setOffline(false);
  }
});
