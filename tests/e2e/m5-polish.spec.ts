import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * M5 polish (spec m5-polish): in 1d, Chest shows the subgroup chips and headings; Upper narrows
 * the list; picking Incline bench press opens 1b; on the exercise's first day a warm-up then a
 * heavier set leaves exactly one PR, on the heavier set, and it survives the server's answer.
 * The Haptics row sits in 4a's Training group. Axe runs on 1d with the subgroup row.
 */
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

test('subgroups in 1d, then the first day best set is the one PR; axe', async ({
  page,
  baseURL,
}, info) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!);

  await (
    info.project.name === 'phone'
      ? page.getByRole('link', { name: 'Log an exercise' })
      : page.getByRole('button', { name: 'Log an exercise' })
  ).click();
  const add = page.getByRole('dialog', { name: 'Log an exercise' });
  await add.getByRole('radio', { name: 'Chest' }).click();

  const subs = add.getByRole('group', { name: 'Chest subgroup' });
  await expect(subs).toBeVisible();
  for (const name of ['All', 'Upper', 'Middle', 'Lower', 'Other']) {
    await expect(subs.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect(add.getByText('Upper · 7')).toBeVisible();
  await expectAxeClean(page);

  await subs.getByRole('button', { name: 'Upper', exact: true }).click();
  await expect(subs.getByRole('button', { name: 'Upper', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(add.getByText('Upper chest · 7')).toBeVisible();
  await expect(add.getByRole('option')).toHaveCount(7);
  await add
    .getByRole('option')
    .filter({ has: page.getByText('Incline bench press', { exact: true }) })
    .click();

  // Day 1: a warm-up, then the working set. Only the heavier set is the PR.
  const log = page.getByRole('dialog', { name: 'Incline bench press' });
  await log.getByRole('textbox', { name: /^Weight/ }).fill('40');
  await log.getByRole('textbox', { name: 'Reps' }).fill('8');
  await log.getByRole('button', { name: 'Log set' }).click();
  await log.getByRole('textbox', { name: /^Weight/ }).fill('60');
  await log.getByRole('textbox', { name: 'Reps' }).fill('5');
  await log.getByRole('button', { name: 'Log set' }).click();

  const warm = log.getByRole('button', { name: /^40 × 8/ });
  const work = log.getByRole('button', { name: /^60 × 5/ });
  await expect(work).toHaveAccessibleName(/PR/);
  await expect(warm).not.toHaveAccessibleName(/PR/);

  // The server recomputes the flags; after its answer the badge is still on the 60 kg set.
  await expect(work).not.toHaveAccessibleName(/waiting to sync/, { timeout: 15_000 });
  await expect(work).toHaveAccessibleName(/PR/);
  await expect(warm).not.toHaveAccessibleName(/PR/);
});

test('4a shows Haptics last in Training', async ({ page, baseURL }) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!);
  await page.goto('/settings');
  // Chromium has navigator.vibrate, so the row shows; it is on by default.
  const toggle = page.getByRole('switch', { name: /Haptics/ }).locator('visible=true');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => localStorage.getItem('trackr:haptics'))).toBe('off');
});
