import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { fakeHealthDay } from '../fake-google/server.mjs';
import { signUpOnboarded } from './helpers';

// The database the e2e server uses (playwright.config.ts).
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://trackr:trackr@127.0.0.1:5434/trackr_dev';
const ACTIVITY_SCOPE = 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly';

/**
 * M6 sleep and heart (spec m6-sleep-heart): connecting asks for sleep and heart too, and the
 * first sync stores the fake's nights (keyed by the wake date, naps ignored), resting heart rate
 * and HRV; 3a shows the six tiles, sleep under them, six metrics in the menu and the day card's Night line;
 * 4f reads them. A connection from before M6 (activity scope only) shows "Add sleep and heart
 * rate"; Allow goes through consent again with the same account and fills 30 days of sleep and
 * heart. Disconnect deletes them. The fake's control state is global, so this file only uses its
 * defaults (consent grants everything asked for).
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

type Day = {
  date: string;
  sleepMin: number | null;
  restingHr: number | null;
  hrvMs: number | null;
};
type ActivityJson = {
  data: {
    today: string;
    grants: { sleep: boolean; heart: boolean };
    connection: { lastSyncedAt: string | null; syncedDays: { count: number } };
    days: Day[];
  };
};
const activity = async (page: Page) =>
  (await (await page.request.get('/api/activity')).json()) as ActivityJson;

async function connect(page: Page) {
  await page.goto('/activity');
  await page.getByRole('link', { name: 'Connect Fitbit' }).locator('visible=true').click();
  await page.waitForURL(/\/activity$/);
  await expect
    .poll(async () => (await activity(page)).data.connection.lastSyncedAt, { timeout: 15_000 })
    .not.toBeNull();
}

/** What Trackr should store for a date from the fake: the main night, resting HR, rounded HRV. */
function want(date: string) {
  const f = fakeHealthDay('fake-health-user-1', date);
  return {
    sleepMin: f.sleep?.sleepMin ?? null,
    restingHr: f.restingHr,
    hrvMs: f.hrvMs == null ? null : Math.round(f.hrvMs),
  };
}

test('sleep and heart: connect, first sync, 3a tiles, metric menu and Night line, 4f; axe', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!);

  // The connect card says what is read now.
  await page.goto('/activity');
  await expect(
    page
      .getByText(/Sleep, resting heart rate, HRV/)
      .locator('visible=true')
      .first(),
  ).toBeVisible();

  await connect(page);
  const { data } = await activity(page);
  expect(data.grants).toEqual({ sleep: true, heart: true });
  for (const day of data.days) {
    expect({
      date: day.date,
      sleepMin: day.sleepMin,
      restingHr: day.restingHr,
      hrvMs: day.hrvMs,
    }).toEqual({ date: day.date, ...want(day.date) });
  }

  // 3a: six tiles, sleep under them, six metrics, the Night line.
  await page.reload();
  await expect(
    page.getByRole('list', { name: 'Today' }).locator('visible=true').locator('> li'),
  ).toHaveCount(6);
  const today = want(data.today);
  if (today.sleepMin == null) {
    await expect(page.getByText('No night recorded').locator('visible=true').first()).toBeVisible();
  } else {
    const h = Math.floor(today.sleepMin / 60);
    const m = today.sleepMin % 60;
    const spoken = [
      h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '',
      m || !h ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    await expect(page.getByText(spoken, { exact: false }).first()).toBeAttached();
  }
  await page.getByRole('button', { name: 'Metric: Steps' }).click();
  await expect(page.getByRole('menuitemradio')).toHaveText([
    'Steps',
    'Active minutes',
    'Calories',
    'Sleep',
    'Resting heart rate',
    'HRV',
  ]);
  await page.getByRole('menuitemradio', { name: 'Sleep' }).click();
  await expect(page.getByRole('button', { name: 'Metric: Sleep' })).toBeVisible();
  await expect(page.getByText('Night', { exact: true }).locator('visible=true')).toBeVisible();
  await expectAxeClean(page);

  // 4f: reads sleep and heart; nothing "Not allowed".
  await page.goto('/settings/google');
  await expect(
    page
      .getByText(/sleep, resting heart rate, HRV/i)
      .locator('visible=true')
      .first(),
  ).toBeVisible();
  await expect(page.getByText('Not allowed')).toHaveCount(0);
  await expectAxeClean(page);
});

test('sleep and heart: a connection from before M6 adds them with Allow; disconnect deletes them', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  const { email } = await signUpOnboarded(page, baseURL!);
  await connect(page);
  const stepsBefore = (await activity(page)).data.days.map((d) => d.date);

  // Make it a pre-M6 connection: the activity scope only, no health rows.
  const sql = postgres(DATABASE_URL, { max: 1 });
  try {
    const [u] = await sql`select id from "user" where email = ${email}`;
    await sql`update google_connection set scopes = ${ACTIVITY_SCOPE} where user_id = ${u.id}`;
    await sql`delete from health_day where user_id = ${u.id}`;
  } finally {
    await sql.end();
  }

  // 3a: the Add card, three metrics; 4f: Not allowed and the Add button.
  await page.goto('/activity');
  const allow = page.getByRole('link', { name: 'Allow on Google' }).locator('visible=true');
  await expect(allow).toBeVisible();
  await page.getByRole('button', { name: 'Metric: Steps' }).click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expectAxeClean(page);
  await page.goto('/settings/google');
  await expect(page.getByText('Not allowed').locator('visible=true').first()).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Add sleep and heart rate' }).locator('visible=true'),
  ).toBeVisible();

  // Allow: consent again (same account), then 30 days of sleep and heart.
  await page.goto('/activity');
  await allow.click();
  await page.waitForURL(/\/activity$/);
  await expect
    .poll(async () => (await activity(page)).data.grants, { timeout: 15_000 })
    .toEqual({ sleep: true, heart: true });
  await expect
    .poll(
      async () =>
        (await activity(page)).data.days.filter((d) => d.sleepMin != null || d.restingHr != null)
          .length,
      { timeout: 15_000 },
    )
    .toBe(stepsBefore.filter((d) => Object.values(want(d)).some((v) => v != null)).length);

  // Disconnect deletes every health day too.
  await page.goto('/settings/google');
  await page.getByRole('button', { name: 'Disconnect' }).locator('visible=true').first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Disconnect and delete data' })
    .click();
  await expect(
    page.getByText('Not connected', { exact: true }).locator('visible=true'),
  ).toBeVisible();
  const after = await activity(page);
  expect(after.data.connection.syncedDays.count).toBe(0);
  expect(after.data.days.every((d) => d.sleepMin === null && d.restingHr === null)).toBe(true);
});
