import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

function parseMetric(text: string): number {
  const match = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!match) {
    throw new Error(`Could not parse numeric metric from "${text}"`);
  }
  return parseFloat(match[0]);
}

test.describe('Screen 4 — Home Air Lab', () => {
  test('sizes room CADR and monotonically reduces projected indoor PM2.5 across higher budget tiers', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/home-lab');

    const cadrEl = page.getByTestId('lab-required-cadr');
    const projectedEl = page.getByTestId('lab-projected-pm25');
    await expect(cadrEl).toBeVisible();
    await expect(projectedEl).toBeVisible();

    const initialCadr = parseMetric((await cadrEl.textContent()) ?? '');

    // Budget tiers: zero-cost > budget-diy > whole-home projected indoor PM2.5
    await page.getByTestId('budget-tier-zero-cost').click();
    const zeroPm25 = parseMetric((await projectedEl.textContent()) ?? '');

    await page.getByTestId('budget-tier-budget-diy').click();
    const diyPm25 = parseMetric((await projectedEl.textContent()) ?? '');

    await page.getByTestId('budget-tier-whole-home').click();
    const wholePm25 = parseMetric((await projectedEl.textContent()) ?? '');

    expect(zeroPm25).toBeGreaterThan(diyPm25);
    expect(diyPm25).toBeGreaterThan(wholePm25);

    // Increase room floor area -> required CADR increases
    await page.getByTestId('lab-room-area-slider').fill('50');
    const largerCadr = parseMetric((await cadrEl.textContent()) ?? '');
    expect(largerCadr).toBeGreaterThan(initialCadr);

    // 4 evidence-graded interventions in catalog
    await expect(page.getByTestId('interventions-catalog').locator('> div')).toHaveCount(4);

    assertNoPageErrors();
  });
});
