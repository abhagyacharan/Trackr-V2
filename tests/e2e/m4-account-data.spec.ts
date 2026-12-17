import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import postgres from 'postgres';
import { latestEmail, signUpOnboarded } from './helpers';

// The database the e2e server uses (playwright.config.ts).
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgres://trackr:trackr@127.0.0.1:5434/trackr_dev';

/**
 * M4 account and data (spec m4-account-data): 4a shows the account; 4h downloads the JSON and the
 * CSV zip, which hold the user's own data; 4i deletes the account once the typed email matches,
 * lands on 0a with the "deleted" note, leaves no row behind and sends the confirmation email.
 * 9a for an unknown URL; /privacy and /terms signed out. Axe runs on 4a, 4h, 4i and 9a.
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

async function rowsOf(userId: string) {
  const sql = postgres(DATABASE_URL, { max: 1 });
  try {
    const [u] = await sql`select count(*)::int as n from "user" where id = ${userId}`;
    const [p] = await sql`select count(*)::int as n from profile where user_id = ${userId}`;
    const [d] = await sql`select count(*)::int as n from split_day where user_id = ${userId}`;
    const [s] = await sql`select count(*)::int as n from session where user_id = ${userId}`;
    return u.n + p.n + d.n + s.n;
  } finally {
    await sql.end();
  }
}

test('account: export JSON and CSV, then delete the account; axe', async ({ page, baseURL }) => {
  await page.addInitScript(() => window.localStorage.setItem('trackr:install-hint', 'seen'));
  const { email } = await signUpOnboarded(page, baseURL!);

  // 4a: the account card shows the email.
  await page.goto('/settings');
  await expect(page.getByText(email).locator('visible=true').first()).toBeVisible();
  await expectAxeClean(page);

  // 4h: JSON download holds this user's account and split.
  await page.getByRole('button', { name: /Export your data/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Export your data' });
  await expect(sheet).toBeVisible();
  await expectAxeClean(page);
  const [json] = await Promise.all([
    page.waitForEvent('download'),
    sheet.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(json.suggestedFilename()).toMatch(/^trackr-export-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await streamText(await json.createReadStream()));
  expect(data.version).toBe(1);
  expect(data.account.email).toBe(email);
  expect(data.split.days.length).toBeGreaterThan(0);
  await expect(sheet.getByText(json.suggestedFilename())).toBeVisible();

  // CSV: a zip with one file per table.
  await sheet.getByRole('radio', { name: /CSV/ }).click();
  const [zip] = await Promise.all([
    page.waitForEvent('download'),
    sheet.getByRole('button', { name: /^Download/ }).click(),
  ]);
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const files = unzipSync(await streamBytes(await zip.createReadStream()));
  expect(Object.keys(files)).toEqual(expect.arrayContaining(['account.csv', 'sets.csv']));
  expect(strFromU8(files['account.csv'])).toContain(email);
  await sheet.getByRole('button', { name: 'Close' }).first().click();

  const me = (await (await page.request.get('/api/auth/get-session')).json()) as {
    user: { id: string };
  };
  expect(await rowsOf(me.user.id)).toBeGreaterThan(0);

  // Something still waiting to sync: the delete must wipe the offline copy anyway.
  const dbName = `trackr-offline-${me.user.id}`;
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('queue', 'readwrite');
          tx.objectStore('queue').put({
            mid: 'e2e-pending',
            mutation: { type: 'habit.tick', habitId: 'x', date: '2026-01-01', done: true },
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    dbName,
  );

  // 4i: Delete forever only once the typed email matches.
  await page.getByRole('button', { name: /Delete account/ }).click();
  const dlg = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: /Delete/ }));
  await expect(dlg.first()).toBeVisible();
  const del = dlg.first().getByRole('button', { name: /Delete forever/ });
  await expect(del).toBeDisabled();
  await dlg.first().getByLabel('Type your email to confirm').fill(email.toUpperCase());
  await expect(del).toBeEnabled();
  await expectAxeClean(page);
  await del.click();

  // 0a with the note; nothing left; signed out; the confirmation email went out.
  await page.waitForURL(/\/\?deleted=1$/);
  await expect(page.getByText('Your account and data are deleted')).toBeVisible();
  expect(await rowsOf(me.user.id)).toBe(0);
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(dbs).not.toContain(dbName);
  // The auth cookies are gone too: 0a stays put instead of sending a stale cookie on to /today.
  expect((await page.context().cookies()).filter((c) => c.name.includes('better-auth'))).toEqual(
    [],
  );
  const mail = await latestEmail(page, email);
  expect(mail.subject).toMatch(/deleted/i);
  await page.goto('/settings');
  await page.waitForURL((u) => !u.pathname.startsWith('/settings'));
});

test('9a for an unknown URL; /privacy and /terms open signed out', async ({ page }) => {
  const res = await page.goto('/no-such-page');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Go to Trackr' })).toBeVisible();
  await expectAxeClean(page);

  await page.goto('/privacy');
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByText(/Limited Use requirements/)).toBeVisible();
  await page.goto('/terms');
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByText(/England and Wales/).first()).toBeVisible();
});

async function streamBytes(stream: NodeJS.ReadableStream): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return new Uint8Array(Buffer.concat(chunks));
}

async function streamText(stream: NodeJS.ReadableStream): Promise<string> {
  return Buffer.from(await streamBytes(stream)).toString('utf8');
}
