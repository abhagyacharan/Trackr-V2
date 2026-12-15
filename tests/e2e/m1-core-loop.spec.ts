import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * M1 core loop on Today (spec m1-core-loop §5–6): + → 1d → search → 1b → log a set on an
 * earlier date, then a heavier one today at the same reps → the PR shows (a red set in 1b,
 * the plate on the row).
 *
 * The account is signed up and onboarded through the screens with Push / Pull / Legs
 * (spec §6: sign up → onboard (PPL) → log a set → PR).
 */
async function setUp(page: Page, baseURL: string) {
  // 1f shows once after onboarding on a phone; these tests are not about it.
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL, { split: /Push \/ Pull \/ Legs/ });
}

/** Today's day heading (phone and desktop both render one; the visible one counts). */
const todayHeading = (page: Page, name: RegExp) =>
  page.getByRole('heading', { level: 1, name }).locator('visible=true');

/** Today and yesterday in the account's time zone (helpers.ts sets Europe/London). */
function londonDates() {
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d);
  const now = new Date();
  return { today: fmt(now), yesterday: fmt(new Date(now.getTime() - 86_400_000)) };
}

async function expectAxeClean(page: Page) {
  // Sheets and dialogs fade in: check them once they are still.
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

/** The + on the phone island, "Log an exercise" in the desktop main column. */
async function openLogAnExercise(page: Page, info: TestInfo) {
  await (
    phone(info)
      ? page.getByRole('link', { name: 'Log an exercise' })
      : page.getByRole('button', { name: 'Log an exercise' })
  ).click();
  const sheet = page.getByRole('dialog', { name: 'Log an exercise' });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function pick(page: Page, name: string, info: TestInfo) {
  const sheet = await openLogAnExercise(page, info);
  await sheet.getByRole('combobox', { name: 'Search exercises' }).fill(name);
  await sheet
    .getByRole('option')
    .filter({ has: page.getByText(name, { exact: true }) })
    .click();
  const log = page.getByRole('dialog', { name });
  await expect(log).toBeVisible();
  return log;
}

async function closeSheet(page: Page, sheet: ReturnType<Page['getByRole']>, info: TestInfo) {
  if (phone(info)) await sheet.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

for (const scheme of ['dark', 'light'] as const) {
  test(`log a lift, then a heavier one at the same reps: the PR shows (${scheme})`, async ({
    page,
    baseURL,
  }, info) => {
    await setUp(page, baseURL!);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/today');
    // Day 1 of the PPL split is next up on a new account.
    await expect(todayHeading(page, /push/i)).toBeVisible();
    await expectAxeClean(page);

    const sheet = await openLogAnExercise(page, info);
    await expectAxeClean(page);
    await sheet.getByRole('combobox', { name: 'Search exercises' }).fill('Bench press');
    await expect(sheet.getByText(/\d+ matches/)).toBeVisible();
    await sheet
      .getByRole('option')
      .filter({ has: page.getByText('Bench press', { exact: true }) })
      .click();

    const log = page.getByRole('dialog', { name: 'Bench press' });
    await expect(log).toBeVisible();
    await expect(log.getByText('First log')).toBeVisible();
    await expect(log.getByRole('button', { name: 'Log set' })).toBeDisabled();
    await expectAxeClean(page);

    // An earlier date first (the date chip), then today.
    const { today, yesterday } = londonDates();
    await log.getByLabel(/^Date:/).fill(yesterday);
    await expect(log.getByText(/^Sets on /)).toBeVisible();
    await log.getByRole('textbox', { name: /^Weight/ }).fill('60');
    await log.getByRole('textbox', { name: 'Reps' }).fill('5');
    await log.getByRole('button', { name: 'Log set' }).click();
    await expect(log.getByRole('button', { name: /^60 × 5/ })).toBeVisible();
    // synced: no waiting mark
    await expect(log.getByRole('button', { name: '60 × 5' })).toBeVisible({ timeout: 15_000 });

    await log.getByLabel(/^Date:/).fill(today);
    await expect(log.getByText("Today's sets")).toBeVisible();
    await expect(log.getByText('No sets yet.')).toBeVisible();
    // The numbers stay for the next set; a heavier one at the same reps.
    await log.getByRole('textbox', { name: /^Weight/ }).fill('62.5');
    await log.getByRole('textbox', { name: 'Reps' }).fill('5');
    await log.getByRole('button', { name: 'Log set' }).click();
    const pr = log.getByRole('button', { name: '62.5 × 5, PR' });
    await expect(pr).toBeVisible({ timeout: 15_000 });
    await expect(pr).toHaveAttribute('data-pr', 'true');
    await expectAxeClean(page);

    await closeSheet(page, log, info);
    const row = page.getByRole('listitem').filter({ hasText: 'Bench press' });
    await expect(row).toContainText('62.5 × 5');
    await expect(row).toContainText('PR');

    // After a reload the server's flags say the same.
    await page.reload();
    await expect(page.getByRole('listitem').filter({ hasText: 'Bench press' })).toContainText('PR');
  });
}

test('a typed weight out of range is explained under the dials', async ({
  page,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/today');
  // Day 1 of the PPL split is next up on a new account.
  await expect(todayHeading(page, /push/i)).toBeVisible();
  const log = await pick(page, 'Bench press', info);
  await log.getByRole('textbox', { name: /^Weight/ }).fill('20');
  await log.getByRole('textbox', { name: 'Reps' }).fill('0');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByText('Reps must be 1 or more.')).toBeVisible();
  await expect(log.getByRole('textbox', { name: 'Reps' })).toHaveAttribute('aria-invalid', 'true');
  await log.getByRole('textbox', { name: 'Reps' }).fill('6');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByRole('button', { name: /^20 × 6/ })).toBeVisible();

  // Tap the set to edit it, then delete it; Undo brings it back.
  await log.getByRole('button', { name: /^20 × 6/ }).click();
  await expect(log.getByText('Editing 20 × 6')).toBeVisible();
  await log.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(log.getByRole('button', { name: /^20 × 6/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(log.getByRole('button', { name: /^20 × 6/ })).toBeVisible();
});

test('no match offers Create, and a new exercise opens the log sheet', async ({
  page,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/today');
  // Day 1 of the PPL split is next up on a new account.
  await expect(todayHeading(page, /push/i)).toBeVisible();
  const sheet = await openLogAnExercise(page, info);
  const name = `Viking press ${Date.now() % 10_000}`;
  await sheet.getByRole('combobox', { name: 'Search exercises' }).fill(name);
  await expect(sheet.getByText(`No exercise called “${name}”`)).toBeVisible();
  await sheet.getByRole('button', { name: `Create “${name}”` }).click();

  const form = page.getByRole('dialog', { name: 'New exercise' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Name')).toHaveValue(name);
  await expectAxeClean(page);
  await form.getByRole('radio', { name: 'Shoulders' }).click();
  await form.getByRole('button', { name: 'Save and log' }).click();

  const log = page.getByRole('dialog', { name });
  await expect(log).toBeVisible();
  await expect(log.getByText('First log')).toBeVisible();
  await log.getByRole('textbox', { name: /^Weight/ }).fill('40');
  await log.getByRole('textbox', { name: 'Reps' }).fill('8');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByRole('button', { name: '40 × 8' })).toBeVisible({ timeout: 15_000 });

  // The same name again is refused under the field.
  await closeSheet(page, log, info);
  const again = await openLogAnExercise(page, info);
  await again.getByRole('combobox', { name: 'Search exercises' }).fill(name.slice(0, -1));
  await again.getByRole('option', { name: /^Create/ }).click();
  const form2 = page.getByRole('dialog', { name: 'New exercise' });
  await form2.getByLabel('Name').fill(name.toUpperCase());
  await form2.getByRole('button', { name: 'Save and log' }).click();
  await expect(form2.getByText(`You already have ${name}.`, { exact: false })).toBeVisible();
});

test('1c Day switcher lists the split and changes only today', async ({ page, baseURL }, info) => {
  await setUp(page, baseURL!);
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1 }).locator('visible=true')).toBeVisible();
  const change = page.getByRole('button', { name: /^Change/ }).locator('visible=true');
  await change.click();
  const switcher = page.getByRole('dialog', { name: 'Change day' });
  await expect(switcher).toBeVisible();
  await expectAxeClean(page);
  const days = switcher.getByRole('listitem').getByRole('button');
  const target = days.nth(1);
  const name = (await target.locator('[data-slot=item-title]').innerText()).split('\n')[0];
  await target.click();
  await expect(switcher).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 1, name: new RegExp(name, 'i') }).locator('visible=true'),
  ).toBeVisible();
  void info;
});
