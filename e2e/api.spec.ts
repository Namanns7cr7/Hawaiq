import { expect, test } from '@playwright/test';

test.describe('HawaIQ API Endpoints', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'API checks run once on desktop project');
  });

  test('GET /api/aqi returns 28 cities and 24-hour forecast', async ({ request }) => {
    const res = await request.get('/api/aqi?cityId=delhi');
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.cities)).toBe(true);
    expect(data.cities).toHaveLength(28);
    expect(data.activeCity.id).toBe('delhi');
    expect(data.activeCity.hourly).toHaveLength(24);
    const providerMsg = `${data.activeCity.source.provider} (isLive=${data.activeCity.source.isLive})`;
    console.log(`[API] AQI provider: ${providerMsg}`);
    test.info().annotations.push({
      type: 'aqi-provider',
      description: providerMsg,
    });
  });

  test('POST /api/planner returns grounded routine plan', async ({ request }) => {
    const res = await request.post('/api/planner', {
      data: {
        cityId: 'delhi',
        members: ['toddler', 'child', 'senior', 'asthmatic'],
        constraints: { schoolRun: true, hasHepaPurifier: true, availableMask: 'kn95-kf94' },
      },
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.plan.memberDirectives).toHaveLength(4);
    expect(data.plan.scheduleBlocks).toHaveLength(6);
  });

  test('POST /api/twin returns deterministic comparison', async ({ request }) => {
    const res = await request.post('/api/twin', {
      data: { cityId: 'delhi', profile: 'child' },
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.comparison.baselineTotalPm25Ug).toBeGreaterThan(
      data.comparison.interventionTotalPm25Ug
    );
    expect(data.comparison.reductionPct).toBeGreaterThan(0);
  });

  test('POST /api/home-lab returns mass-balance CADR result', async ({ request }) => {
    const res = await request.post('/api/home-lab', {
      data: {
        outdoorPm25: 140,
        roomAreaM2: 24,
        ceilingHeightM: 2.8,
        budgetTier: 'mid-hepa',
        targetAch: 5,
      },
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.result.requiredCadrM3H).toBe(336);
    expect(data.result.projectedIndoorPm25).toBeLessThan(data.result.unmitigatedIndoorPm25);
  });

  test('POST /api/assistant executes server tools and rejects empty messages', async ({
    request,
  }) => {
    const okRes = await request.post('/api/assistant', {
      data: {
        message: 'When is the safest time for my child to walk in New Delhi today and what is the exposure reduction with a KN95 mask?',
        cityId: 'delhi',
        profile: 'child',
      },
    });
    expect(okRes.status()).toBe(200);
    const okData = await okRes.json();
    expect(okData.guardrailStatus.noInventedAqi).toBe(true);
    expect(okData.toolCalls.length).toBeGreaterThanOrEqual(2);

    const badRes = await request.post('/api/assistant', {
      data: { message: '   ', cityId: 'delhi' },
    });
    expect(badRes.status()).toBe(400);
  });

  test('POST /api/profile persists and GET /api/profile retrieves household', async ({
    request,
  }) => {
    const postRes = await request.post('/api/profile', {
      data: {
        householdKey: 'pw-e2e-household',
        defaultCityId: 'tokyo',
        members: ['adult', 'senior'],
        constraints: { hasHepaPurifier: true },
      },
    });
    expect(postRes.status()).toBe(200);

    const getRes = await request.get('/api/profile?householdKey=pw-e2e-household');
    expect(getRes.status()).toBe(200);
    const data = await getRes.json();
    expect(data.profile.defaultCityId).toBe('tokyo');
  });
});
