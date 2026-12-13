import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// /dev/kit is 404 in production builds, so this runs against a dev server:
//   pnpm dev   (port 3000)   then   KIT_BASE_URL=http://127.0.0.1:3000 pnpm test:e2e kit
// Screenshots go to test-results/kit/.
const base = process.env.KIT_BASE_URL;
test.skip(!base, 'set KIT_BASE_URL to a running `pnpm dev` to check the kit');

for (const scheme of ['dark', 'light'] as const) {
  for (const path of ['/dev/kit', '/dev/kit/shell']) {
    test(`${path} in ${scheme}: screenshot and axe`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(`${base}${path}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await page.screenshot({
        path: `test-results/kit/${info.project.name}-${scheme}-${path.split('/').pop()}.png`,
        fullPage: path === '/dev/kit',
      });
      const results = await new AxeBuilder({ page }).analyze();
      const bad = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      );
      expect(
        bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
      ).toEqual([]);
    });
  }
}
