import { expect, test, type Page } from '@playwright/test';
import { signUpOnboarded } from './helpers';

/** Folding phones shut and open, phones upright and on their side, tablets, laptops, desktops. */
const SCREENS = [
  [280, 653],
  [344, 882],
  [360, 640],
  [412, 915],
  [673, 841],
  [884, 1104],
  [844, 390],
  [768, 1024],
  [820, 1180],
  [1024, 1366],
  [1180, 820],
  [1366, 650],
  [1920, 1080],
  [2560, 1300],
] as const;

/** What sticks out of the page sideways: how far the page scrolls, and the first few culprits. */
const sticksOut = (page: Page) =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const by = document.documentElement.scrollWidth - W;
    if (by <= 0) return [];
    return [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > W + 1)
      .slice(0, 4)
      .map((e) => `${by}px ${e.tagName} ${(e.textContent ?? '').trim().slice(0, 30)}`);
  });

test('every screen size: the website fits', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    for (const path of ['/', '/signup', '/signin']) {
      await page.goto(path);
      expect(await sticksOut(page), `${path} at ${width} × ${height}`).toEqual([]);
    }
  }
});

test('every screen size: the app fits', async ({ page, baseURL }) => {
  test.slow();
  await signUpOnboarded(page, baseURL!);
  for (const path of ['/today', '/progress', '/activity', '/settings']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached();
    for (const [width, height] of SCREENS) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => sticksOut(page), `${path} at ${width} × ${height}`).toEqual([]);
    }
  }
});

test('the website on a phone: no barbell, and the three sets play by themselves', async ({
  page,
}) => {
  await page.setViewportSize({ width: 384, height: 735 });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-stage');
  await expect(page.locator('.runway').first()).toBeHidden();
  // the whole phone, then room, then the next section
  const gap = await page.evaluate(() => {
    const at = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    return at('#log').top - at('.phones .phone:last-child').bottom;
  });
  expect(gap).toBeGreaterThan(48);

  const climb = page.locator('.climb');
  await expect(climb).toHaveAttribute('data-plays', '');
  await expect(climb).not.toHaveAttribute('data-pr');
  await climb.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(climb).toHaveAttribute('data-pr', '', { timeout: 10_000 });
  await expect(climb.locator('.nums [data-num="2"]').first()).toHaveAttribute('data-at', 'now');

  // Your data is words with a line between them
  await expect(page.getByRole('heading', { name: 'Unplug Fitbit' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Disconnect' })).toBeHidden();
});
