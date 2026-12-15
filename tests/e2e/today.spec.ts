import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { latestEmail, signUpOnboarded } from './helpers';

// The shell shows both layouts in the DOM (one hidden by CSS), so look at visible things only.
// The account is onboarded with the suggested split, so Today opens on Day 1.
test('Today shows the next-up day, the date and the verify banner; verifying removes it', async ({
  page,
  baseURL,
}, testInfo) => {
  const { email } = await signUpOnboarded(page, baseURL!);
  await page.goto('/today');

  // phone: the short date beside the day; desktop: the long date in the panel
  const parts = (weekday: 'short' | 'long', month: 'short' | 'long') =>
    Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        weekday,
        day: 'numeric',
        month,
      })
        .formatToParts(new Date())
        .map((p) => [p.type, p.value]),
    );
  const s = parts('short', 'short');
  const l = parts('long', 'long');
  const phone = testInfo.project.name === 'phone';
  if (phone) {
    await expect(page.getByText(`${s.weekday} ${s.day} ${s.month}`)).toBeVisible();
  } else {
    await expect(page.getByText(`${l.weekday} ${l.day} ${l.month}`)).toBeVisible();
  }
  await expect(
    page
      .getByText(/^Day 1 of \d+$/)
      .locator('visible=true')
      .first(),
  ).toBeVisible();

  const banner = page.getByRole('status').filter({ hasText: 'Confirm your email' });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(email);

  await banner.getByRole('button', { name: 'Resend' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Check your email for the new link' }),
  ).toBeVisible();
  const res = await page.request.get(`/api/dev/outbox?to=${encodeURIComponent(email)}`);
  expect((await res.json()).data.length).toBe(2);

  const mail = await latestEmail(page, email);
  const link = mail.links.find((l) => l.includes('/api/auth/verify-email'))!;
  expect(link).toBeTruthy();
  await page.goto(link);
  await page.goto('/today');
  await expect(
    page
      .getByText(/^Day 1 of \d+$/)
      .locator('visible=true')
      .first(),
  ).toBeVisible();
  await expect(page.getByText('Confirm your email')).toHaveCount(0);
});

test('the tabs open Progress, Activity and Settings; Sign out ends the session', async ({
  page,
  baseURL,
}) => {
  await signUpOnboarded(page, baseURL!);
  await page.goto('/today');

  for (const name of ['Progress', 'Activity', 'Settings']) {
    await page
      .getByRole('navigation', { name: 'Main' })
      .locator('visible=true')
      .getByRole('link', { name })
      .click();
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .locator('visible=true')
        .getByRole('link', { name }),
    ).toHaveAttribute('aria-current', 'page');
  }

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/today');
  await expect(page).toHaveURL(/\/signin\?next=%2Ftoday/);
});

for (const scheme of ['dark', 'light'] as const) {
  test(`Today has no serious accessibility violations in ${scheme}`, async ({ page, baseURL }) => {
    await signUpOnboarded(page, baseURL!);
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/today');
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    await expect(
      page
        .getByText(/^Day 1 of \d+$/)
        .locator('visible=true')
        .first(),
    ).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual(
      [],
    );
  });
}
