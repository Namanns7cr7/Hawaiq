import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

function parseMetric(text: string): number {
  const match = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!match) {
    throw new Error(`Could not parse numeric metric from "${text}"`);
  }
  return parseFloat(match[0]);
}

test.describe('Screen 3 — Exposure Digital Twin', () => {
  test('computes deterministic before/after doses, adapts to toddler profile, and updates when protections are removed', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/twin');

    const baselineEl = page.getByTestId('twin-baseline-dose');
    const interventionEl = page.getByTestId('twin-intervention-dose');
    const reductionEl = page.getByTestId('twin-reduction-pct');

    await expect(baselineEl).toBeVisible();
    await expect(interventionEl).toBeVisible();
    await expect(reductionEl).toBeVisible();

    const adultBaseline = parseMetric((await baselineEl.textContent()) ?? '');
    const adultIntervention = parseMetric((await interventionEl.textContent()) ?? '');
    const adultReduction = Math.abs(parseMetric((await reductionEl.textContent()) ?? ''));

    expect(adultIntervention).toBeLessThan(adultBaseline);
    expect(adultReduction).toBeGreaterThan(0);

    // Switch to toddler profile -> lower minute ventilation -> lower baseline dose
    await page.getByTestId('twin-profile-toddler').click();
    const toddlerBaseline = parseMetric((await baselineEl.textContent()) ?? '');
    expect(toddlerBaseline).toBeLessThan(adultBaseline);

    // Reproducibility check: reload and re-select toddler -> identical baseline dose
    await page.reload();
    await page.getByTestId('twin-profile-toddler').click();
    const toddlerBaselineReloaded = parseMetric((await baselineEl.textContent()) ?? '');
    expect(toddlerBaselineReloaded).toBe(toddlerBaseline);

    // Remove mask and HEPA purifier -> intervention dose increases
    const toddlerProtectedIntervention = parseMetric((await interventionEl.textContent()) ?? '');
    await page.getByTestId('int-mask-select').selectOption('none');
    await page.getByTestId('int-hepa-checkbox').uncheck();
    const toddlerUnprotectedIntervention = parseMetric((await interventionEl.textContent()) ?? '');
    expect(toddlerUnprotectedIntervention).toBeGreaterThan(toddlerProtectedIntervention);

    assertNoPageErrors();
  });
});
