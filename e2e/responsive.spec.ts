import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

const ROUTES: { path: string; slug: string }[] = [
  { path: '/', slug: 'home' },
  { path: '/planner', slug: 'planner' },
  { path: '/twin', slug: 'twin' },
  { path: '/home-lab', slug: 'home-lab' },
  { path: '/assistant', slug: 'assistant' },
];

const EXTRA_WIDTHS = [
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'small-mobile-360', width: 360, height: 780 },
];

test.describe('Responsive Layout, Accessibility & Visual Screenshots', () => {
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
        `Horizontal overflow on ${route.path} (${testInfo.project.name}): scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);

      await page.screenshot({
        path: `test-results/screens/${testInfo.project.name}-${route.slug}.png`,
        fullPage: true,
        animations: 'disabled',
      });

      assertNoPageErrors();
    });
  }

  test('1024px tablet and 360px small mobile have zero horizontal overflow across all 5 screens', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Extra viewport matrix runs once under desktop-chromium'
    );
    test.setTimeout(120_000);
    const assertNoPageErrors = attachPageErrorGuard(page);

    for (const vp of EXTRA_WIDTHS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ROUTES) {
        await page.goto(route.path, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('h1')).toBeVisible();
        await page.waitForTimeout(450);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Overflow at ${vp.name} on ${route.path}: scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
        ).toBeLessThanOrEqual(overflow.innerWidth + 1);

        await page.screenshot({
          path: `test-results/screens/${vp.name}-${route.slug}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
    }

    assertNoPageErrors();
  });

  test('supports prefers-reduced-motion and keyboard Tab navigation', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Accessibility & reduced-motion check runs once on desktop-chromium'
    );
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();

    // Reduced motion renders static EarthPoster fallback cleanly
    await expect(page.getByTestId('hawaiq-globe-stage').locator('[data-earth-poster]')).toBeVisible();

    // First Tab lands on Skip to content link
    await page.keyboard.press('Tab');
    const activeText = await page.evaluate(() => document.activeElement?.textContent ?? '');
    expect(activeText).toContain('Skip to content');

    assertNoPageErrors();
  });
});
