import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

test.describe('Screen 2 — AI Family Routine Planner', () => {
  test('renders schedule blocks, toggles family member profiles, and adapts to city selection', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/planner');

    const headline = page.getByTestId('planner-headline');
    const directivesGrid = page.getByTestId('member-directives-grid');
    const scheduleList = page.getByTestId('schedule-blocks-list');

    await expect(headline).toBeVisible();
    await expect(directivesGrid).toBeVisible();
    await expect(scheduleList).toBeVisible();
    await expect(scheduleList.locator('> div')).toHaveCount(6);

    // Default household has 3 members: adult, child, senior
    await expect(directivesGrid.locator('> div')).toHaveCount(3);

    // Toggle toddler and asthmatic on -> 5 cards
    await page.getByTestId('profile-toggle-toddler').click();
    await page.getByTestId('profile-toggle-asthmatic').click();
    await expect(page.getByTestId('directive-card-toddler')).toBeVisible();
    await expect(page.getByTestId('directive-card-asthmatic')).toBeVisible();
    await expect(directivesGrid.locator('> div')).toHaveCount(5);

    // Toggle toddler off -> disappears
    await page.getByTestId('profile-toggle-toddler').click();
    await expect(page.getByTestId('directive-card-toddler')).toHaveCount(0);

    // Switch city to Stockholm
    await page.locator('#planner-city').selectOption('stockholm');
    await expect(headline).toContainText('Stockholm');

    assertNoPageErrors();
  });
});
