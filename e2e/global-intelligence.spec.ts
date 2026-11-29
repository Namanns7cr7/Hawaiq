import { expect, test } from '@playwright/test';
import { attachPageErrorGuard } from './helpers';

test.describe('Screen 1 — Global Pollution Intelligence', () => {
  test('loads globe or fallback, switches layers, cities, time scrubber, corridors, 24-col histogram, and nav links', async ({
    page,
  }) => {
    const assertNoPageErrors = attachPageErrorGuard(page);

    await page.goto('/');

    const globeStage = page.getByTestId('hawaiq-globe-stage');
    const aqiBadge = page.getByTestId('active-city-aqi-badge');
    await expect(globeStage).toBeVisible();
    await expect(aqiBadge).toBeVisible();
    await expect(aqiBadge).toHaveText(/AQI \d+/);

    // Wait for either the WebGL canvas or the reduced-motion / fallback poster
    const canvasLocator = globeStage.locator('canvas');
    const posterLocator = globeStage.locator('[data-earth-poster]');
    await expect(canvasLocator.or(posterLocator).first()).toBeAttached({ timeout: 20_000 });
    // EarthPoster mounts immediately as a placeholder while the dynamic EarthCanvas chunk loads; give WebGL a moment to mount
    await canvasLocator.waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
    const hasCanvas = (await canvasLocator.count()) > 0;
    const rendererMsg = hasCanvas ? 'WebGL 3D Canvas rendered' : 'CSS EarthPoster fallback rendered';
    console.log(`[${test.info().project.name}] Globe renderer: ${rendererMsg}`);
    test.info().annotations.push({
      type: 'globe-renderer',
      description: rendererMsg,
    });

    // Layer tabs
    for (const tabName of ['Fine PM2.5', 'Coarse PM10', 'Smog & Haze', 'US EPA AQI']) {
      const tab = page.getByRole('tab', { name: tabName });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
    }

    // City switching
    const tokyoRow = page.getByTestId('city-row-tokyo');
    await tokyoRow.scrollIntoViewIfNeeded();
    await tokyoRow.click();
    await expect(page.locator('h1')).toContainText('Tokyo');
    await expect(tokyoRow).toHaveAttribute('aria-pressed', 'true');

    const lahoreRow = page.getByTestId('city-row-lahore');
    await lahoreRow.scrollIntoViewIfNeeded();
    await lahoreRow.click();
    await expect(page.locator('h1')).toContainText('Lahore');

    // Time scrubber
    const slider = page.getByTestId('globe-hour-slider');
    await slider.fill('6');
    await expect(page.getByText('06:00 Local', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Live Now' }).click();
    await expect(page.getByText('Real-Time', { exact: true })).toBeVisible();

    // Aerosol Corridor
    await page.getByRole('button', { name: 'Indo-Gangetic Plain Plume' }).click();
    await expect(page.getByText(/Northwesterly winter boundary-layer transport/)).toBeVisible();

    // 24-column histogram regression test
    const bars = page.locator('[aria-label="24-hour PM2.5 profile"] [role="listitem"]');
    await expect(bars).toHaveCount(24);
    const box0 = await bars.nth(0).boundingBox();
    const box1 = await bars.nth(1).boundingBox();
    expect(box0).not.toBeNull();
    expect(box1).not.toBeNull();
    expect(box1!.x).toBeGreaterThan(box0!.x);
    expect(Math.abs(box1!.y - box0!.y)).toBeLessThan(40);

    // Navigation across all 5 screens
    const navTargets: { href: string; pattern: RegExp }[] = [
      { href: '/planner', pattern: /\/planner$/ },
      { href: '/twin', pattern: /\/twin$/ },
      { href: '/home-lab', pattern: /\/home-lab$/ },
      { href: '/assistant', pattern: /\/assistant$/ },
      { href: '/', pattern: /\/$/ },
    ];
    for (const target of navTargets) {
      const link = page.locator(`header a[href="${target.href}"]:visible`).first();
      await link.click();
      await expect(page).toHaveURL(target.pattern);
    }

    assertNoPageErrors();
  });
});
