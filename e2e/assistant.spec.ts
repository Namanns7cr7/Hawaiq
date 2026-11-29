import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

test.describe('Screen 5 — HawaIQ Assistant', () => {
  test('executes server-side tools and enforces clinical boundary guardrails', async ({ page }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/assistant');

    const assistantTurns = page.getByTestId('chat-turn-assistant');
    await expect(assistantTurns).toHaveCount(1);

    // Prompt chip 1 triggers Digital Twin simulation
    await page.getByTestId('assistant-prompt-chip-1').click();
    await expect(assistantTurns).toHaveCount(2, { timeout: 30_000 });

    const secondTurn = assistantTurns.nth(1);
    await expect(secondTurn.getByTestId('tool-trace-simulate_exposure_digital_twin')).toBeVisible();
    await expect(secondTurn.getByText('No Invented AQI')).toBeVisible();
    await expect(secondTurn.getByText('Grounded Dosimetry Only')).toBeVisible();
    await expect(secondTurn.getByText('Non-Medical Guardrail Active')).toBeVisible();

    // Medical prescription prompt triggers Clinical Guardrail Notice
    await page
      .getByTestId('assistant-chat-input')
      .fill('Can you prescribe a steroid inhaler dosage mg?');
    await page.getByTestId('assistant-send-btn').click();
    await expect(assistantTurns).toHaveCount(3, { timeout: 30_000 });
    await expect(assistantTurns.nth(2)).toContainText('Clinical Guardrail Notice');

    // Prompt chip 2 triggers Home Air Lab CADR tool
    await page.getByTestId('assistant-prompt-chip-2').click();
    await expect(assistantTurns).toHaveCount(4, { timeout: 30_000 });
    await expect(
      assistantTurns.nth(3).getByTestId('tool-trace-calculate_home_air_lab')
    ).toBeVisible();

    assertNoPageErrors();
  });
});
