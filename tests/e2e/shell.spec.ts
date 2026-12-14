import { expect, test } from '@playwright/test';
import { signUpOnboarded } from './helpers';

// The (tabs) layout renders the shell once: moving between tabs keeps the same island and
// panel nodes (no remount), so the active pill can slide instead of jumping.
test('the tab island and panel stay mounted across tabs', async ({ page, baseURL }) => {
  await signUpOnboarded(page, baseURL!);
  await page.goto('/today');
  await page.evaluate(() => {
    const w = window as unknown as Record<string, Element | null>;
    w.__island = document.querySelector('[data-island]');
    w.__aside = document.querySelector('[data-shell-aside]');
  });

  for (const name of ['Progress', 'Activity', 'Settings', 'Today']) {
    await page
      .getByRole('navigation', { name: 'Main' })
      .locator('visible=true')
      .getByRole('link', { name })
      .click();
    await expect(page).toHaveURL(new RegExp(`/${name.toLowerCase()}$`));
    const current = page
      .getByRole('navigation', { name: 'Main' })
      .locator('visible=true')
      .getByRole('link', { name });
    await expect(current).toHaveAttribute('aria-current', 'page');
    const same = await page.evaluate(() => {
      const w = window as unknown as Record<string, Element | null>;
      return (
        w.__island === document.querySelector('[data-island]') &&
        w.__aside === document.querySelector('[data-shell-aside]') &&
        !!w.__island?.isConnected
      );
    });
    expect(same).toBe(true);
  }
});

test('the + opens Today with ?add=1', async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'phone', 'the + lives in the phone island');
  await signUpOnboarded(page, baseURL!);
  await page.goto('/progress');
  await page.getByRole('link', { name: 'Log an exercise' }).click();
  await expect(page).toHaveURL(/\/today\?add=1$/);
});
