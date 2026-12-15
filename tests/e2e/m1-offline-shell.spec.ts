import { expect, test } from '@playwright/test';
import { signUpOnboarded } from './helpers';

// The service worker (src/app/sw.ts, built by `serwist build` in `pnpm build`) keeps the app
// shell and visited pages, so Today opens with no network after one online visit.
// Checks that Today's heading renders (the day's name), whatever the content below it.
test('Today opens offline after one online visit', async ({ page, context, baseURL }) => {
  await signUpOnboarded(page, baseURL!);
  await page.goto('/today');
  await expect(page.getByRole('heading', { level: 1 }).locator('visible=true')).toBeVisible();

  // OfflineProvider registers the worker once it is mounted around the app; registering the
  // same URL again is a no-op, so the test does not depend on where that happens.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  // One visit with the worker in control: the page goes through it and is kept.
  const online = await page.reload();
  expect(online?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading', { level: 1 }).locator('visible=true')).toBeVisible();

  // The other tab roots are warmed on request (the provider asks on each load).
  await page.evaluate(() =>
    navigator.serviceWorker.controller!.postMessage({
      type: 'trackr:warm-pages',
      urls: ['/progress'],
    }),
  );
  await page.waitForFunction(async () => {
    const cache = await caches.open('trackr-pages');
    return (await cache.match('/progress', { ignoreVary: true })) !== undefined;
  });
  // Data from /api is never cached by the worker.
  expect(
    await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
      }
      return urls.filter((u) => new URL(u).pathname.startsWith('/api/'));
    }),
  ).toEqual([]);

  await context.setOffline(true);
  try {
    const offline = await page.reload();
    expect(offline?.fromServiceWorker()).toBe(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await expect(page.getByRole('heading', { level: 1 }).locator('visible=true')).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Main' }).locator('visible=true'),
    ).toBeVisible();

    await page.goto('/progress');
    await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
