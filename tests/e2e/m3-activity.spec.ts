import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fakeDay } from '../fake-google/server.mjs';
import { signUpOnboarded } from './helpers';

/**
 * M3 activity (spec m3-activity): 3a shows the connect card; Connect goes through the fake
 * Google's consent and back to /activity?connected=1, which runs the first sync (30 days); the
 * stored days equal what the fake sent (a missing day stays null); 4f says Connected; 4g
 * disconnects and deletes every synced day; 3a is back on the connect card. Axe runs on 3a and 4f.
 *
 * The fake's control state is global, so this file only uses its defaults (approve, linked).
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

type ActivityJson = {
  ok: boolean;
  data: {
    today: string;
    connection: { status: string; lastSyncedAt: string | null; syncedDays: { count: number } };
    days: {
      date: string;
      steps: number | null;
      activeMinutes: number | null;
      caloriesKcal: number | null;
      distanceM: number | null;
    }[];
  };
};

const activity = async (page: Page) =>
  (await (await page.request.get('/api/activity')).json()) as ActivityJson;

test('activity: connect Fitbit, first sync, 4f connected, disconnect deletes the days; axe', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  await signUpOnboarded(page, baseURL!);

  // 3a not connected: what Trackr reads, and Connect.
  await page.goto('/activity');
  const connect = page.getByRole('link', { name: 'Connect Fitbit' }).locator('visible=true');
  await expect(connect).toBeVisible();
  await expect(
    page.getByText('Steps, active minutes, calories, distance').locator('visible=true').first(),
  ).toBeVisible();
  await expectAxeClean(page);

  // Consent (the fake approves) → callback → /activity?connected=1 → first sync.
  await connect.click();
  await page.waitForURL(/\/activity$/);
  await expect
    .poll(async () => (await activity(page)).data.connection.lastSyncedAt, { timeout: 15_000 })
    .not.toBeNull();
  await expect(page.getByRole('list', { name: 'Today' }).locator('visible=true')).toBeVisible();

  // The stored days are the fake's, for 30 days ending today (London), gaps as null.
  const { data } = await activity(page);
  expect(data.today).toBe(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()),
  );
  expect(data.connection.status).toBe('active');
  expect(data.days).toHaveLength(30);
  for (const day of data.days) {
    const want = fakeDay('fake-health-user-1', day.date);
    expect({ date: day.date, ...pick(day) }).toEqual({ date: day.date, ...pick(want) });
  }
  expect(data.connection.syncedDays.count).toBe(30);
  await expectAxeClean(page);

  // 4f: Connected; Disconnect → 4g → Not connected.
  await page.goto('/settings/google');
  await expect(page.getByText('Connected', { exact: true }).locator('visible=true')).toBeVisible();
  await expectAxeClean(page);
  await page.getByRole('button', { name: 'Disconnect' }).locator('visible=true').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('30');
  await dialog.getByRole('button', { name: 'Disconnect and delete data' }).click();
  await expect(
    page.getByText('Not connected', { exact: true }).locator('visible=true'),
  ).toBeVisible();

  // Every synced day is gone; 3a is back on the connect card.
  const after = await activity(page);
  expect(after.data.connection.status).toBe('none');
  expect(after.data.connection.syncedDays.count).toBe(0);
  expect(after.data.days.every((d) => d.steps === null && d.caloriesKcal === null)).toBe(true);
  await page.goto('/activity');
  await expect(
    page.getByRole('link', { name: 'Connect Fitbit' }).locator('visible=true'),
  ).toBeVisible();
});

function pick(d: {
  steps: number | null;
  activeMinutes: number | null;
  caloriesKcal: number | null;
  distanceM: number | null;
}) {
  return {
    steps: d.steps,
    activeMinutes: d.activeMinutes,
    caloriesKcal: d.caloriesKcal,
    distanceM: d.distanceM,
  };
}
