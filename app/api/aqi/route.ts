import { NextRequest, NextResponse } from 'next/server';
import { TRANSBOUNDARY_CORRIDORS } from '@/lib/aqi/cities';
import { getAllCitiesPollutionSnapshots, getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validateAqiQuery } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'aqi'), getApiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  const { searchParams } = new URL(req.url);
  const parsed = validateAqiQuery(searchParams);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  const { cityId, mode, refresh } = parsed.data;

  try {
    if (mode === 'single') {
      const city = await getCityPollutionSnapshot(cityId, { forceRefresh: refresh });
      return NextResponse.json({ city, corridors: TRANSBOUNDARY_CORRIDORS });
    }

    const cities = await getAllCitiesPollutionSnapshots(cityId);
    const activeCity = cities.find((c) => c.id === cityId) ?? cities[0];

    return NextResponse.json({
      activeCity,
      cities,
      corridors: TRANSBOUNDARY_CORRIDORS,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return serverErrorResponse('Failed to load air quality data', err);
  }
}
