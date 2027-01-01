import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { signUpOnboarded } from './helpers';

// The database the e2e server uses (playwright.config.ts).
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://trackr:trackr@127.0.0.1:5434/trackr_dev';

/**
 * M7 insights (spec m7-insights): after connecting Fitbit, the stored nights are replaced with a
 * known history (30 normal nights, then a short night with low HRV) and the next sync is moved
 * out of the way, so Today shows "Below your normal" and 1g explains it. Then a lift gets six
 * weeks of sets with no PR in the last three, and 2a and 2b say it has stalled, with the sleep
 * change next to it.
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

async function connect(page: Page) {
  await page.goto('/activity');
  await page.getByRole('link', { name: 'Connect Fitbit' }).locator('visible=true').click();
  await page.waitForURL(/\/activity$/);
  await expect
    .poll(
      async () =>
        (
          (await (await page.request.get('/api/activity')).json()) as {
            data: { connection: { lastSyncedAt: string | null } };
          }
        ).data.connection.lastSyncedAt,
      { timeout: 15_000 },
    )
    .not.toBeNull();
}

/** YYYY-MM-DD in a time zone. */
const dayIn = (tz: string, d: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

test('insights: Ready card and 1g, then a stalled lift on 2a and 2b; axe', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  const { email } = await signUpOnboarded(page, baseURL!);
  await connect(page);

  const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
  let exerciseId = '';
  let exerciseName = '';
  try {
    const [u] = await sql`select id from "user" where email = ${email}`;
    const [p] = await sql`select time_zone from profile where user_id = ${u.id}`;
    const today = dayIn(p.time_zone, new Date());

    // Keep the tick and on-open sync from replacing the seeded nights.
    await sql`update google_connection set last_synced_at = now(), next_sync_at = now() + interval '1 day' where user_id = ${u.id}`;
    await sql`delete from health_day where user_id = ${u.id}`;
    // 41 days of 7 h 10 asleep, HRV 42, resting HR 57; the last three weeks sleep 6 h 20;
    // last night 5 h 40 with HRV 31.
    for (let i = 41; i >= 0; i--) {
      const date = addDays(today, -i);
      const sleep = i === 0 ? 340 : i < 21 ? 380 : 430;
      const hrv = i === 0 ? 31 : 42;
      await sql`insert into health_day (user_id, date, sleep_min, resting_hr, hrv_ms, synced_at)
        values (${u.id}, ${date}, ${sleep}, 57, ${hrv}, now())`;
    }

    // A lift with PRs 42 to 22 days ago and four sessions since with none.
    const [ex] =
      await sql`select id, name from exercise where user_id = ${u.id} order by name limit 1`;
    exerciseId = ex.id;
    exerciseName = ex.name;
    const sets: [number, number, string | null][] = [
      [42, 60_000, 'e1rm'],
      [38, 62_500, 'e1rm'],
      [34, 65_000, 'e1rm'],
      [30, 67_500, 'e1rm'],
      [26, 70_000, 'e1rm'],
      [22, 72_500, 'e1rm'],
      [18, 70_000, null],
      [12, 70_000, null],
      [8, 67_500, null],
      [3, 70_000, null],
    ];
    for (const [ago, w, pr] of sets) {
      const date = addDays(today, -ago);
      await sql`insert into lift_set (id, user_id, exercise_id, date, weight_g, reps, e1rm_g, pr_kind, first_log, logged_at)
        values (gen_random_uuid(), ${u.id}, ${ex.id}, ${date}, ${w}, 5, ${Math.round((w * 35) / 30)}, ${pr}, ${ago === 42}, ${`${date}T10:00:00Z`})`;
    }
  } finally {
    await sql.end();
  }

  // 1a: Below your normal, with the reasons; the card opens 1g.
  await page.goto('/today');
  const card = page.getByRole('button', { name: /Below your normal/ }).locator('visible=true');
  await expect(card).toBeVisible({ timeout: 15_000 });
  // Last night's 5 h 40 is within 45 min of the 6 h 20 normal, so only HRV is a reason.
  await expect(card).toHaveAccessibleName(/HRV\s31\sms\s\(your\snormal\s42\)/);
  await expectAxeClean(page);
  await card.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Sleep last night')).toBeVisible();
  await expect(sheet.getByText('HRV', { exact: true })).toBeVisible();
  await expect(sheet.getByText('Resting heart rate')).toBeVisible();
  await expect(sheet.getByRole('img')).toHaveCount(3);
  await expectAxeClean(page);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 3a: the same answer on its tile, and the same sheet.
  await page.goto('/activity');
  const tile = page
    .getByRole('button', { name: /^Ready to train\s*Below normal\s*HRV down$/ })
    .locator('visible=true');
  await expect(tile).toBeVisible({ timeout: 15_000 });
  await expectAxeClean(page);
  await tile.click();
  await expect(sheet.getByText('Below your normal').first()).toBeVisible();
  await expect(sheet.getByRole('link')).toHaveCount(0);
  await expectAxeClean(page);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 2a: the stalled mark on the lift's row.
  await page.goto('/progress');
  await expect(page.getByText('Stalled').locator('visible=true').first()).toBeVisible({
    timeout: 15_000,
  });

  // 2b: No PR in 3 weeks, with the sleep change (7 h 10 → 6 h 18, last night included).
  await page.goto(`/progress/${exerciseId}`);
  await expect(
    page.getByRole('heading', { name: exerciseName }).locator('visible=true').first(),
  ).toBeVisible();
  await expect(page.getByText('No PR in 3 weeks').locator('visible=true').first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: /was 7 hours 10 minutes, now 6 hours 18 minutes/ })
      .locator('visible=true')
      .first(),
  ).toBeVisible();
  await expect(
    page
      .getByText(/A change of rep range or a lighter week often helps/)
      .locator('visible=true')
      .first(),
  ).toBeVisible();
  await expectAxeClean(page);
});
