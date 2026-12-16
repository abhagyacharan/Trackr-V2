import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * M2 habits and exercises (spec m2-progress-habits §3, §5): Settings → Habits (4d) adds Creatine
 * from a suggestion and Fish oil by typing; Today (1a) shows the streak card and both tiles; a
 * tick made offline waits, syncs when the network is back and is still there after a reload;
 * 4e lists the onboarding exercises, says so when a search finds none, and an exercise archived
 * through 1e moves under "Show archived". Axe runs on 1a, 4d and 4e.
 */
async function expectAxeClean(page: Page) {
  // Sheets and toasts fade in: check once everything is still.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual(
    [],
  );
}

/** Today renders the phone and the desktop layout; the visible copy is the one that counts. */
const tile = (page: Page, name: string) =>
  page.getByRole('checkbox', { name: new RegExp(`^${name}`) }).locator('visible=true');

test('habits: add on 4d, tick on Today offline, sync, reload; streak card; axe', async ({
  page,
  context,
  baseURL,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!, { split: /Push \/ Pull \/ Legs/ });

  // Settings lists the two new rows.
  await page.goto('/settings');
  await expect(page.getByRole('link', { name: /^Habits/ })).toContainText('0 active');
  await expect(page.getByRole('link', { name: /^Exercises/ })).toBeVisible();
  await page.getByRole('link', { name: /^Habits/ }).click();
  await page.waitForURL(/\/settings\/habits$/);

  // 4d empty: a suggestion adds at once, then a typed one.
  await expect(page.getByText('Pick a few to start')).toBeVisible();
  await page.getByRole('button', { name: 'Creatine' }).click();
  const rows = page.getByRole('listitem');
  await expect(rows.filter({ hasText: 'Creatine' })).toContainText('0 of last 7 days');
  await page.getByRole('button', { name: 'Add habit' }).click();
  const field = page.getByRole('textbox', { name: 'New habit' });
  await field.fill('Fish oil');
  await field.press('Enter');
  await expect(rows.filter({ hasText: 'Fish oil' })).toBeVisible();
  await expect(
    page.getByText('2 of 10 active. The first four show on Today.').locator('visible=true'),
  ).toBeVisible();

  // A taken name is refused in words, under the field.
  await page.getByRole('button', { name: 'Add habit' }).click();
  await page.getByRole('textbox', { name: 'New habit' }).fill('creatine');
  await page.getByRole('textbox', { name: 'New habit' }).press('Enter');
  await expect(page.getByText('You already have Creatine.')).toBeVisible();
  await expectAxeClean(page);

  // Today: the streak card and both tiles.
  await page.goto('/today');
  await expect(page.locator('[data-streak]').locator('visible=true')).toBeVisible();
  await expect(page.getByText('Streak starts this week').locator('visible=true')).toBeVisible();
  await expect(tile(page, 'Creatine')).toHaveAttribute('aria-checked', 'false');
  await expect(tile(page, 'Fish oil')).toBeVisible();
  await expectAxeClean(page);

  // Tick with no signal: it shows at once, waits, then syncs.
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();
  await tile(page, 'Creatine').click();
  await expect(tile(page, 'Creatine')).toHaveAttribute('aria-checked', 'true');
  const synced = page.waitForResponse((r) => r.url().includes('/api/sync') && r.ok(), {
    timeout: 20_000,
  });
  await context.setOffline(false);
  await synced;
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeHidden();

  await page.reload();
  await expect(tile(page, 'Creatine')).toHaveAttribute('aria-checked', 'true');
  await expect(tile(page, 'Fish oil')).toHaveAttribute('aria-checked', 'false');
});

test('exercises 4e: list, search with no match, archive through 1e; axe', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!, { split: /Push \/ Pull \/ Legs/ });

  await page.goto('/settings/exercises');
  const bench = page.getByRole('listitem').filter({ hasText: 'Bench press' });
  await expect(bench).toContainText('Never logged');
  await expectAxeClean(page);

  const search = page.getByRole('searchbox', { name: 'Search exercises' });
  await search.fill('Hip thruster');
  await expect(page.getByText('No exercise called "Hip thruster"')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create "Hip thruster"' })).toBeVisible();
  await search.fill('bench');
  await expect(bench).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');

  // Archive through 1e: it leaves the list and waits under Show archived.
  await bench.getByRole('button').click();
  const sheet = page.getByRole('dialog', { name: 'Edit exercise' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Archive' }).click();
  await expect(sheet).toBeHidden();
  await expect(bench).toBeHidden();
  await page.getByRole('button', { name: /^Show archived \(1\)/ }).click();
  await expect(page.getByRole('button', { name: 'Restore Bench press' })).toBeVisible();
  await expectAxeClean(page);

  // New exercise opens 1e to create.
  await page.getByRole('button', { name: 'New exercise' }).click();
  await expect(page.getByRole('dialog', { name: 'New exercise' })).toBeVisible();
});
