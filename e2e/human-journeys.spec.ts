import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

test.describe('Phase 6 — Human-Centric Product Journeys (Scenarios A–F)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Human journey suite runs on desktop-chromium; responsive multi-viewport suite covers mobile & tablet'
    );
  });

  test('Scenario A — First-time user understands location, risk, and daily steps within seconds', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/');
    await expect(page.getByTestId('briefing-freshness')).toBeVisible();
    await expect(page.getByTestId('active-city-aqi-badge')).toHaveText(/AQI \d+/);
    await expect(page.getByText('Most important step right now')).toBeVisible();

    // First-time user searches for a city in plain text
    const search = page.getByTestId('city-search-input');
    await search.fill('London');
    await expect(page.getByTestId('city-row-london')).toBeVisible();
    await page.getByTestId('city-row-london').click();
    await expect(page.locator('h1')).toContainText('London');

    // Clear search and verify navigation to daily plan works naturally
    await page.getByRole('link', { name: /Build today’s plan/ }).click();
    await expect(page).toHaveURL(/\/planner$/);
    await expect(page.getByTestId('planner-headline')).toContainText('London');

    assertNoPageErrors();
  });

  test('Scenario B — Delhi student (7 AM run, 9 AM commute, ₹500 budget) gets practical low-cost guidance', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/planner');
    await page.getByTestId('preset-delhi-student').click();

    await expect(page.getByTestId('planner-headline')).toContainText('New Delhi');
    await expect(page.getByTestId('planner-budget-select')).toHaveValue('500');
    await expect(page.getByTestId('directive-card-adult')).toContainText('₹500/month budget');
    await expect(page.getByTestId('directive-card-adult')).toContainText('N95');

    // Navigate to Assistant and ask the student's question
    await page.locator('header a[href="/assistant"]:visible').first().click();
    await expect(page).toHaveURL(/\/assistant$/);

    await page
      .getByTestId('assistant-chat-input')
      .fill('How should I plan my day when pollution is severe?');
    await page.getByTestId('assistant-send-btn').click();

    const turns = page.getByTestId('chat-turn-assistant');
    await expect(turns).toHaveCount(2, { timeout: 30_000 });
    const reply = turns.nth(1);
    await expect(reply).toContainText('New Delhi');
    await expect(reply).toContainText('₹500');
    await expect(reply).not.toContainText('**');
    await expect(reply).not.toContainText('###');

    assertNoPageErrors();
  });

  test('Scenario C — Family with two children and older adult gets personalized chronological guidance', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/planner');
    await page.getByTestId('preset-family-kids').click();

    await expect(page.getByTestId('directive-card-toddler')).toBeVisible();
    await expect(page.getByTestId('directive-card-child')).toContainText('×2');
    await expect(page.getByTestId('directive-card-senior')).toBeVisible();

    // Verify chronological timeline order (hours are strictly non-decreasing)
    const blocks = page.getByTestId('schedule-blocks-list').locator('> div');
    await expect(blocks).toHaveCount(6);
    const hours: number[] = [];
    for (let i = 0; i < 6; i++) {
      const txt = (await blocks.nth(i).textContent()) ?? '';
      const m = txt.match(/(\d{2}):00\s*[–-]/);
      if (m) hours.push(Number(m[1]));
    }
    expect(hours.length).toBe(6);
    for (let i = 1; i < hours.length; i++) {
      expect(hours[i]).toBeGreaterThanOrEqual(hours[i - 1]);
    }

    assertNoPageErrors();
  });

  test('Scenario D — Exposure Twin separates pollution dose from CO2 and updates for indoor exercise & metro', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/twin');
    await expect(page.getByTestId('co2-comparison-card')).toBeVisible();
    await expect(page.getByText(/Why exposure ≠ carbon emissions/)).toBeVisible();

    // Switch Adjusted Routine exercise to outdoor, then back to indoor -> indoor lowers inhaled PM2.5
    await page.getByTestId('int-exercise-mode').selectOption('outdoor');
    const outdoorDose = parseFloat(
      ((await page.getByTestId('twin-intervention-dose').textContent()) ?? '').replace(/[^\d.]/g, '')
    );

    await page.getByTestId('int-exercise-mode').selectOption('indoor');
    const indoorDose = parseFloat(
      ((await page.getByTestId('twin-intervention-dose').textContent()) ?? '').replace(/[^\d.]/g, '')
    );
    expect(indoorDose).toBeLessThan(outdoorDose);

    // Compare Private Car vs Metro in CO2 card
    await page.getByTestId('base-commute-mode').selectOption('private-car-open');
    await page.getByTestId('int-commute-mode').selectOption('metro-rail');
    const co2Text = (await page.getByTestId('co2-comparison-card').textContent()) ?? '';
    expect(co2Text).toContain('g CO₂e/day');

    assertNoPageErrors();
  });

  test('Scenario E — Assistant answers all 5 natural questions naturally without raw markdown', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/assistant');
    const questions = [
      'Can I go running today?',
      'My daughter has outdoor sports practice.',
      'I cannot afford an air purifier. What can I do?',
      "What's the difference between AQI and PM2.5?",
      'What happens if the pollution data is unavailable?',
    ];

    const assistantTurns = page.getByTestId('chat-turn-assistant');
    for (let i = 0; i < questions.length; i++) {
      await page.getByTestId('assistant-chat-input').fill(questions[i]);
      await page.getByTestId('assistant-send-btn').click();
      await expect(assistantTurns).toHaveCount(i + 2, { timeout: 30_000 });
      const turn = assistantTurns.nth(i + 1);
      await expect(turn).not.toContainText('**');
      await expect(turn).not.toContainText('###');
    }

    assertNoPageErrors();
  });

  test('Scenario F — Graceful API failure handling, empty input validation, and state persistence across reload', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    // 1. Simulate /api/aqi failure -> honest offline banner appears, app keeps working
    await page.route('**/api/aqi**', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"upstream down"}' })
    );
    await page.goto('/');
    await expect(page.getByTestId('api-offline-banner')).toBeVisible();
    await expect(page.getByTestId('data-freshness-badge')).toContainText('Offline');
    await page.unroute('**/api/aqi**');

    // 2. State persistence across reload & navigation
    await page.getByTestId('city-row-tokyo').click();
    await expect(page.locator('h1')).toContainText('Tokyo');
    await page.reload();
    await expect(page.locator('h1')).toContainText('Tokyo');

    // 3. Empty assistant submission shows inline validation instead of crashing
    await page.goto('/assistant');
    await page.getByTestId('assistant-chat-input').fill('   ');
    await page.getByTestId('assistant-send-btn').click();
    await expect(page.getByTestId('assistant-validation-error')).toBeVisible();

    assertNoPageErrors();
  });
});
