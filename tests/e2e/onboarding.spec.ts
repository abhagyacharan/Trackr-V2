import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded, signUpViaApi } from './helpers';

// The shell shows both layouts in the DOM (one hidden by CSS), so look at visible things only.

async function pickAbout(page: Page) {
  await page.getByRole('radio', { name: /Lifting regularly/ }).click();
  await page.getByRole('radio', { name: /Build muscle/ }).click();
}

/** Measured once the step is in and has faded in: half faded, its colours are not the real ones. */
async function expectNoSeriousAxe(page: Page) {
  await expect(page).toHaveTitle(/Trackr/);
  await page.waitForFunction(
    () =>
      !document.querySelector('[aria-busy="true"]') &&
      document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual(
    [],
  );
}

test('sign up, four steps choosing PPL, then Start training lands on Today', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);

  // Any app page sends a not-onboarded user to their step.
  await page.goto('/today');
  await expect(page).toHaveURL(/\/onboarding\/hi$/);
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await page.getByRole('link', { name: 'Set up my training' }).click();
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  await expect(page.getByRole('heading', { name: 'About you' })).toBeVisible();
  await expect(page.getByText('Step 1 of 4')).toBeVisible();

  // 0h: Next waits for both answers.
  const next = page.getByRole('button', { name: 'Next' });
  await expect(next).toBeDisabled();
  await pickAbout(page);
  await expect(next).toBeEnabled();
  await next.click();

  // 0i: days a week, units, time zone (from the sign-up cookie).
  await expect(page).toHaveURL(/\/onboarding\/week$/);
  await expect(page.getByRole('heading', { name: 'Your week' })).toBeVisible();
  await expect(page.getByText('Europe/London')).toBeVisible();
  await page.getByRole('radio', { name: '5' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  // 0j: 5 days suggests Push / Pull / Legs, first and marked.
  await expect(page).toHaveURL(/\/onboarding\/split$/);
  const cards = page.getByRole('button').filter({ hasText: / days · / });
  await expect(cards.first()).toContainText('Suggested for 5 days a week');
  await expect(cards.first()).toContainText('Push / Pull / Legs');
  await cards.first().click();

  // 0k: Push, Pull, Legs, Rest.
  await expect(page).toHaveURL(/\/onboarding\/edit$/);
  await expect(page.getByText('4 days in the rotation')).toBeVisible();
  for (const name of ['Push', 'Pull', 'Legs', 'Rest']) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Start training' }).click();
  await expect(page).toHaveURL(/\/today$/);

  // Finished: onboarding is closed.
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/today$/);
  await page.goto('/onboarding/week');
  await expect(page).toHaveURL(/\/today$/);
});

test('0w Hi: a fresh account lands on it once; after saving 0h it is gone', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/today');
  await expect(page).toHaveURL(/\/onboarding\/hi$/);
  await expect(page).toHaveTitle(/^Welcome .+ Trackr$/);
  await expect(page.getByRole('heading', { name: 'Hi there' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

  // 0h itself stays reachable directly.
  await page.goto('/onboarding/about');
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  await pickAbout(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\/onboarding\/week$/);

  // Saved: /onboarding and /onboarding/hi resume at 0i instead of saying hi again.
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/onboarding\/week$/);
  await page.goto('/onboarding/hi');
  await expect(page).toHaveURL(/\/onboarding\/week$/);
});

test('resume: leaving at 0i and coming back lands on 0i with the earlier answers kept', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/onboarding/about');
  await pickAbout(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\/onboarding\/week$/);

  await page.goto('/today');
  await expect(page).toHaveURL(/\/onboarding\/week$/);
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/onboarding\/week$/);
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/onboarding\/week$/);

  // A later step than the saved one goes back to the saved one.
  await page.goto('/onboarding/edit');
  await expect(page).toHaveURL(/\/onboarding\/week$/);

  // Back to 0h: the answers are still picked.
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  await expect(page.getByRole('radio', { name: /Lifting regularly/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Build muscle/ })).toBeChecked();

  await page.goto('/onboarding/nope');
  await expect(page.getByText(/could not be found|404/i).first()).toBeVisible();
});

test('Back keeps answers on every step; picking a split again replaces edits after a confirm', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/onboarding/about');
  await pickAbout(page);
  await page.getByRole('button', { name: 'Next' }).click();

  await page.getByRole('radio', { name: '3' }).click();
  await page.getByRole('radio', { name: 'lb' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\/onboarding\/split$/);
  await expect(
    page.getByRole('button').filter({ hasText: 'Suggested for 3 days a week' }),
  ).toContainText('Full body');

  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/onboarding\/week$/);
  await expect(page.getByRole('radio', { name: '3' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'lb' })).toBeChecked();
  await page.getByRole('button', { name: 'Next' }).click();

  // Pick Push / Pull / Legs, rename Push, go Back and pick again.
  await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  await expect(page).toHaveURL(/\/onboarding\/edit$/);
  await page.getByRole('button', { name: 'Rename Push' }).click();
  const name = page.getByLabel('Day name');
  await name.fill('Chest day');
  await name.press('Enter');
  await expect(page.getByText('Chest day', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/onboarding\/split$/);
  await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Replace your edits?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep my edits' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/onboarding\/split$/);

  await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  await page
    .getByRole('dialog', { name: 'Replace your edits?' })
    .getByRole('button', { name: 'Replace' })
    .click();
  await expect(page).toHaveURL(/\/onboarding\/edit$/);
  await expect(page.getByText('Push', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Chest day')).toHaveCount(0);
});

test('Back before a rename has saved: picking a split still asks before it replaces the edit', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/onboarding/about');
  await pickAbout(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  // Saving a template writes every exercise: seconds on a busy machine.
  await expect(page).toHaveURL(/\/onboarding\/edit$/, { timeout: 15_000 });

  // Hold the rename on its way out, so 0j is rendered from the split as it was before it.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/onboarding/edit', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Rename Push' }).click();
  const name = page.getByLabel('Day name');
  await name.fill('Chest day');
  const renamed = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/onboarding/edit'),
  );
  await name.press('Enter');
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/onboarding\/split$/);
  const ppl = page.getByRole('button', { name: /Push \/ Pull \/ Legs/ });
  await expect(ppl).toBeVisible();
  release();
  await renamed;

  await ppl.click();
  const dialog = page.getByRole('dialog', { name: 'Replace your edits?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep my edits' }).click();
  await page.goto('/onboarding/edit');
  await expect(page.getByText('Chest day', { exact: true })).toBeVisible();
});

test('Start empty: 0k asks for a first day and Start training stays off until there is one', async ({
  page,
  baseURL,
}) => {
  await signUpViaApi(page, baseURL!);
  await page.goto('/onboarding/about');
  await pickAbout(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Start empty' }).click();
  await expect(page).toHaveURL(/\/onboarding\/edit$/);
  await expect(page.getByText('No days yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start training' })).toBeDisabled();

  await page.getByRole('button', { name: 'Add your first day' }).click();
  const name = page.getByLabel('Day name');
  await expect(name).toBeVisible();
  await name.fill('Full body A');
  await name.press('Enter');
  await expect(page.getByText('Full body A', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start training' })).toBeEnabled();

  // Add an exercise from the catalogue, then Create one that is not in it.
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByPlaceholder('Search exercises').fill('bench press');
  await page
    .getByRole('option', { name: /^Bench press/ })
    .first()
    .click();
  await expect(page.getByText('Bench press', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByPlaceholder('Search exercises').fill('Viking press');
  await page.getByRole('option', { name: /Create .Viking press./ }).click();
  await expect(page.getByText('Viking press', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Remove Bench press from Full body A' }).click();
  await expect(page.getByText('Bench press', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Start training' }).click();
  await expect(page).toHaveURL(/\/today$/);
});

test('4b and 4c: rename, reorder by keyboard, add a rest day, delete, and edit one day', async ({
  page,
  baseURL,
}) => {
  await signUpOnboarded(page, baseURL!);
  await page.goto('/settings');
  await page.getByRole('main').getByRole('link', { name: /Split/ }).click();
  await expect(page).toHaveURL(/\/settings\/split$/);
  await expect(page.getByRole('heading', { name: 'Split', level: 1 }).first()).toBeVisible();
  const count = page.getByText(/days in the rotation/);
  await expect(count).toContainText('next up');

  const names = () =>
    page
      .locator('[data-slot="sortable-item"]')
      .locator('[data-slot="item-title"], .font-bold')
      .allTextContents();
  void names;

  // Keyboard reorder: pick up the first day's handle, move it down one, drop.
  const first = page.getByRole('button', { name: /^Move / }).first();
  const firstName = (await first.getAttribute('aria-label'))!.replace('Move ', '');
  await first.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: /^Move / }).nth(1)).toHaveAttribute(
    'aria-label',
    `Move ${firstName}`,
  );
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Move / }).nth(1)).toHaveAttribute(
    'aria-label',
    `Move ${firstName}`,
  );

  // Add a rest day.
  const before = await page.getByRole('button', { name: /^Options for / }).count();
  await page.getByRole('button', { name: 'Add rest' }).click();
  await expect(page.getByRole('button', { name: /^Options for / })).toHaveCount(before + 1);

  // Rename through the row menu.
  await page
    .getByRole('button', { name: `Options for ${firstName}` })
    .first()
    .click();
  await page.getByRole('button', { name: 'Rename' }).click();
  const field = page.getByLabel('Day name');
  await field.fill('Chest & tris');
  await field.press('Enter');
  await expect(page.getByText('Chest & tris').first()).toBeVisible();

  // Delete with a confirm.
  await page.getByRole('button', { name: 'Options for Chest & tris' }).click();
  await page.getByRole('button', { name: 'Delete day' }).click();
  await expect(
    page
      .getByRole('alertdialog')
      .or(page.getByRole('dialog'))
      .getByText('Delete Chest & tris?')
      .first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Delete day' }).click();
  await expect(page.getByText('Chest & tris')).toHaveCount(0);

  // 4c: open a day, add, remove with Undo.
  await page
    .getByRole('main')
    .getByRole('link', { name: /exercises?$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/split\/[0-9a-f-]{36}$/);
  const rows = page.getByRole('button', { name: /^Remove .* from / });
  await expect(rows.first()).toBeVisible();
  const n = await rows.count();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByPlaceholder('Search exercises').fill('Zercher');
  await page.getByRole('option').first().click();
  await expect(rows).toHaveCount(n + 1);
  await rows.first().click();
  await expect(rows).toHaveCount(n);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rows).toHaveCount(n + 1);
  await page.reload();
  await expect(rows).toHaveCount(n + 1);

  // Not-owned or unknown ids are a plain 404.
  await page.goto('/settings/split/00000000-0000-4000-8000-000000000000');
  await expect(page.getByText(/could not be found|404/i).first()).toBeVisible();
});

for (const scheme of ['dark', 'light'] as const) {
  test(`axe: every onboarding step and 4b/4c in ${scheme}`, async ({ page, baseURL }) => {
    test.slow(); // about a dozen axe runs
    await signUpViaApi(page, baseURL!);
    await page.emulateMedia({ colorScheme: scheme });

    await page.goto('/onboarding/about');
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    await expectNoSeriousAxe(page);
    await pickAbout(page);
    await expectNoSeriousAxe(page);
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page).toHaveURL(/\/onboarding\/week$/);
    await expectNoSeriousAxe(page);
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page).toHaveURL(/\/onboarding\/split$/);
    await expectNoSeriousAxe(page);
    await page.getByRole('button', { name: 'Start empty' }).click();

    await expect(page).toHaveURL(/\/onboarding\/edit$/);
    await expectNoSeriousAxe(page); // empty
    await page.getByRole('link', { name: 'Back' }).click();
    await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
    await expect(page).toHaveURL(/\/onboarding\/edit$/);
    await expect(page.getByText('4 days in the rotation')).toBeVisible();
    await expectNoSeriousAxe(page);

    await page.getByRole('button', { name: 'Add exercise' }).first().click();
    await expect(page.getByPlaceholder('Search exercises')).toBeVisible();
    await expectNoSeriousAxe(page);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Start training' }).click();
    await expect(page).toHaveURL(/\/today$/);

    await page.goto('/settings');
    await expectNoSeriousAxe(page);
    await page.goto('/settings/split');
    await expect(page.getByText('4 days in the rotation')).toBeVisible();
    await expectNoSeriousAxe(page);
    await page.getByRole('button', { name: 'Options for Push' }).click();
    await expect(page.getByRole('button', { name: 'Move down' })).toBeVisible();
    await expectNoSeriousAxe(page);
    await page.keyboard.press('Escape');

    await page.getByRole('main').getByRole('link', { name: /Push/ }).click();
    await expect(page).toHaveURL(/\/settings\/split\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('button', { name: /^Remove / }).first()).toBeVisible();
    await expectNoSeriousAxe(page);
  });
}
