import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

const ROUTES: { path: string; slug: string }[] = [
  { path: '/', slug: 'home' },
  { path: '/planner', slug: 'planner' },
  { path: '/twin', slug: 'twin' },
  { path: '/home-lab', slug: 'home-lab' },
  { path: '/assistant', slug: 'assistant' },
];

test.describe('Responsive Layout & Visual Screenshots', () => {
  for (const route of ROUTES) {
    test(`no horizontal overflow on ${route.path}`, async ({ page }, testInfo) => {
      test.setTimeout(90_000);
      const assertNoPageErrors = attachPageErrorGuard(page);

      await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toBeVisible();
      await page.waitForTimeout(800);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));

      expect(
        overflow.scrollWidth,
        `Horizontal overflow detected on ${route.path} (${testInfo.project.name}): scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);

      await page.screenshot({
        path: `test-results/screens/${testInfo.project.name}-${route.slug}.png`,
        fullPage: true,
        animations: 'disabled',
      });

      assertNoPageErrors();
    });
  }
});
