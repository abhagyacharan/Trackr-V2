import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/**
 * M8 workouts (spec m8-workouts): start an activity, train, finish and read its summary, also
 * with no network; the bar on the other tabs; heart rate from the faked Health API on the sets;
 * edit times and delete; another name, which next up follows; another user's activity is a plain 404. The fake's control state is
 * global, so this file only uses its defaults (a reading every 5 seconds).
 */
async function setUp(page: Page, baseURL: string) {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL, { split: /Push \/ Pull \/ Legs/ });
}

/** Measured once the data is in and has faded in: half faded, its colours are not the real ones. */
async function expectAxeClean(page: Page) {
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

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).locator('visible=true');
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { name }).locator('visible=true').first();

/** Finish asks first; `axe` checks the question too. */
async function finish(page: Page, axe = false) {
  await button(page, 'Finish').click();
  const sheet = page.getByRole('dialog', { name: 'Finish this activity?' });
  await expect(sheet.getByRole('button', { name: 'Keep going' })).toBeVisible();
  if (axe) await expectAxeClean(page);
  await sheet.getByRole('button', { name: 'Finish activity' }).click();
}

async function start(page: Page, kind = 'Weight training') {
  await button(page, 'Start activity').click();
  const sheet = page.getByRole('dialog', { name: 'Start activity' });
  await sheet.getByRole('radio', { name: new RegExp(`^${kind}`) }).click();
  await sheet.getByRole('button', { name: 'Start' }).click();
  await expect(page).toHaveURL(/\/activity\/now$/);
}

/** One set of the day's first lift, through the sheet Today uses. */
async function logSet(page: Page, phone: boolean) {
  await button(page, 'Log first set').click();
  const log = page.getByRole('dialog');
  await log.getByRole('textbox', { name: /^Weight/ }).fill('60');
  await log.getByRole('textbox', { name: 'Reps' }).fill('5');
  await log.getByRole('button', { name: 'Log set' }).click();
  await expect(log.getByRole('button', { name: /^60 × 5/ })).toBeVisible();
  if (phone) await log.getByRole('button', { name: 'Done' }).click();
  else await page.keyboard.press('Escape');
  await expect(log).toBeHidden();
  await expect(button(page, 'Log next set')).toBeVisible();
}

const idIn = (page: Page) => new URL(page.url()).pathname.split('/').pop()!;
const SUMMARY_URL = /\/activity\/[0-9a-f-]{36}$/;

/** More, then Rename, by keyboard or by press; answers the open sheet. */
async function openRename(page: Page, keyboard = false) {
  await button(page, 'More').click();
  const item = page.getByRole('menuitem', { name: 'Rename' });
  await expect(item).toBeVisible();
  if (keyboard) {
    await page.keyboard.press('ArrowDown');
    await expect(item).toBeFocused();
    await page.keyboard.press('Enter');
  } else {
    await item.click();
  }
  const sheet = page.getByRole('dialog', { name: 'Rename' });
  await expect(sheet.getByRole('button', { name: 'Save name' })).toBeVisible();
  return sheet;
}

type Summary = {
  data: {
    workout: { title: string; sets: number; totalG: number; endedAt: string | null };
    heart: { state: string; avg: number | null };
  };
};
const summary = async (page: Page, id: string) => {
  const res = await page.request.get(`/api/workouts/${id}`);
  return res.ok() ? ((await res.json()) as Summary).data : null;
};

test('start, log a set, finish, undo, edit the times, and heart rate lands on the set', async ({
  page,
  baseURL,
}, info) => {
  const phone = info.project.name === 'phone';
  await setUp(page, baseURL!);
  await page.goto('/activity');
  await start(page);
  await expect(heading(page, 'Push')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).locator('visible=true')).toHaveCount(
    phone ? 0 : 1,
  );
  await expectAxeClean(page);
  await logSet(page, phone);

  // Another tab shows the bar; it leads back.
  await page.goto('/progress');
  const bar = page.getByRole('link', { name: /^Back to Push, Last set/ });
  await expect(bar).toBeVisible();
  await expectAxeClean(page);
  await bar.click();
  await expect(page).toHaveURL(/\/activity\/now$/);

  // Pause holds the clock.
  await button(page, 'Pause').click();
  await expect(button(page, 'Resume')).toBeVisible();
  await button(page, 'Resume').click();

  // Finish, Undo, finish again.
  await finish(page, true);
  await expect(page).toHaveURL(SUMMARY_URL);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page).toHaveURL(/\/activity\/now$/);
  await expect(button(page, 'Log next set')).toBeVisible();
  await finish(page);
  await expect(page).toHaveURL(SUMMARY_URL);
  await expect(page.getByText('Your first timed Push').locator('visible=true')).toBeVisible();
  const id = idIn(page);
  await expect.poll(async () => (await summary(page, id))?.workout.endedAt ?? null).not.toBeNull();

  // It started 20 minutes earlier.
  await button(page, 'More').click();
  await page.getByRole('menuitem', { name: 'Edit times' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit times' });
  const earlier = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
  }).format(Date.now() - 20 * 60_000);
  await edit.getByLabel('Started').fill(earlier);
  await edit.getByRole('button', { name: 'Save times' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText('See your heart rate on each set')).toBeVisible();

  // Connect Fitbit: the first sync reads the heart rate for exactly that time.
  await page.goto('/activity');
  await page.getByRole('link', { name: 'Connect Fitbit' }).locator('visible=true').first().click();
  await page.waitForURL(/\/activity$/);
  await expect
    .poll(async () => (await summary(page, id))?.heart.state, { timeout: 20_000 })
    .toBe('full');
  await page.goto(`/activity/${id}`);
  await expect(page.locator('[data-heart="full"]')).toBeVisible();
  await expect(page.getByTestId('chosen-set')).toContainText('60 × 5');
  await expectAxeClean(page);

  // The list has it, and it is on the Activity page.
  await page.goto('/activity/history');
  await expect(page.locator(`[data-workout="${id}"]`)).toContainText('1 set');
});

test('offline: start, log, close the app, finish and read the summary; it syncs later', async ({
  page,
  context,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/activity');
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, {
    timeout: 15_000,
  });
  await page.reload();
  for (const path of ['/activity', '/activity/now', '/activity/summary', '/activity/history']) {
    await expect
      .poll(
        () =>
          page.evaluate(async (p) => {
            const cache = await caches.open('trackr-pages');
            return (await cache.match(p, { ignoreVary: true })) !== undefined;
          }, path),
        { timeout: 15_000 },
      )
      .toBe(true);
  }
  await expect(button(page, 'Start activity')).toBeEnabled();

  await context.setOffline(true);
  await start(page);
  await logSet(page, info.project.name === 'phone');

  // Closed and opened again: the same activity, from the phone.
  const again = await context.newPage();
  await page.close();
  await again.goto('/activity/now');
  await expect(heading(again, 'Push')).toBeVisible();
  await expect(button(again, 'Log next set')).toBeVisible();

  await finish(again);
  await expect(again).toHaveURL(SUMMARY_URL);
  await expect(again.getByText('60 × 5').locator('visible=true').first()).toBeVisible();
  const id = idIn(again);
  // No page was ever saved for this address.
  await again.reload();
  await expect(heading(again, 'Push')).toBeVisible();
  await expect(again.getByText('60 × 5').locator('visible=true').first()).toBeVisible();
  // A new name needs no network either.
  const sheet = await openRename(again);
  await sheet.getByRole('radio', { name: 'Full body' }).click();
  await sheet.getByRole('button', { name: 'Save name' }).click();
  await expect(heading(again, 'Full body')).toBeVisible();

  await context.setOffline(false);
  await expect
    .poll(async () => (await summary(again, id))?.workout.endedAt ?? null, { timeout: 20_000 })
    .not.toBeNull();
  const got = (await summary(again, id))!;
  expect(got.workout.sets).toBe(1);
  await expect.poll(async () => (await summary(again, id))?.workout.title).toBe('Full body');
  await expect.poll(() => nextUp(again)).toEqual({ chosen: null, next: 'Push' });
});

/** Next up on the server, by name. */
const nextUp = async (page: Page) => {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(Date.now());
  const res = await page.request.get(`/api/today?date=${date}`);
  const { data } = (await res.json()) as {
    data: {
      chosenDayId: string | null;
      nextUp: { dayId: string | null };
      splitDays: { id: string; name: string }[];
    };
  };
  const name = (id: string | null) => data.splitDays.find((d) => d.id === id)?.name ?? null;
  return { chosen: name(data.chosenDayId), next: name(data.nextUp.dayId) };
};

test('rename: another split day while training, Full body after it, and own words', async ({
  page,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/activity');
  await start(page);
  await logSet(page, info.project.name === 'phone');

  // While training: it was the Pull day after all.
  let sheet = await openRename(page, true);
  await expect(sheet.getByRole('radio', { name: 'Push' })).toBeChecked();
  await expectAxeClean(page);
  await sheet.getByRole('radio', { name: 'Pull' }).click();
  await expect(sheet.getByTestId('rename-note')).toContainText('Legs is next');
  await sheet.getByRole('button', { name: 'Save name' }).click();
  await expect(sheet).toBeHidden();
  await expect(heading(page, 'Pull')).toBeVisible();
  await expect.poll(async () => (await nextUp(page)).chosen).toBe('Pull');

  await finish(page);
  await expect(page).toHaveURL(SUMMARY_URL);
  const id = idIn(page);
  await expect(page.getByText('Your first timed Pull').locator('visible=true')).toBeVisible();

  // On the summary: every muscle, so no day of the split, and the split has not moved.
  sheet = await openRename(page);
  await sheet.getByRole('radio', { name: 'Full body' }).click();
  await expect(sheet.getByTestId('rename-note')).toContainText('Push is next');
  await sheet.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Renamed to Full body. Push is next')).toBeVisible();
  await expect(heading(page, 'Full body')).toBeVisible();
  await expect.poll(async () => (await summary(page, id))?.workout.title).toBe('Full body');
  await expect.poll(() => nextUp(page)).toEqual({ chosen: null, next: 'Push' });
  await expectAxeClean(page);

  // Own words, kept after a reload; Today still has the set.
  sheet = await openRename(page);
  await sheet.getByRole('textbox', { name: 'Or your own name' }).fill('  Back and arms ');
  await sheet.getByRole('button', { name: 'Save name' }).click();
  await expect(heading(page, 'Back and arms')).toBeVisible();
  await expect.poll(async () => (await summary(page, id))?.workout.title).toBe('Back and arms');
  await page.reload();
  await expect(heading(page, 'Back and arms')).toBeVisible();
  await page.goto('/today');
  await expect(page.getByText('60 × 5').locator('visible=true').first()).toBeVisible();
});

test('deleting keeps the sets; a missing or another user’s activity is the same 404', async ({
  page,
  browser,
  baseURL,
}, info) => {
  await setUp(page, baseURL!);
  await page.goto('/activity');
  await start(page);
  await logSet(page, info.project.name === 'phone');
  await finish(page);
  await expect(page).toHaveURL(SUMMARY_URL);
  const id = idIn(page);
  await expect.poll(async () => (await summary(page, id))?.workout.endedAt ?? null).not.toBeNull();

  // Someone else: 404 for the page and the API, as for an id that never was.
  const other = await browser.newContext({ baseURL });
  const theirs = await other.newPage();
  await setUp(theirs, baseURL!);
  for (const path of [id, randomUUID(), 'nonsense']) {
    expect((await theirs.goto(`/activity/${path}`))?.status()).toBe(404);
    expect((await theirs.request.get(`/api/workouts/${path}`)).status()).toBe(404);
  }
  await other.close();

  await button(page, 'More').click();
  await page.getByRole('menuitem', { name: 'Delete activity' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete activity' }).click();
  await expect(page).toHaveURL(/\/activity(\/history)?$/);
  await expect.poll(async () => (await page.request.get(`/api/workouts/${id}`)).status()).toBe(404);
  await page.goto('/today');
  await expect(page.getByText('60 × 5').locator('visible=true').first()).toBeVisible();
});
