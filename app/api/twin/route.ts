import { NextRequest, NextResponse } from 'next/server';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { calculateExposureDigitalTwin } from '@/lib/exposure/digital-twin';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validateTwinRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'twin'), getApiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return badRequestResponse('Invalid JSON payload');
  }

  const parsed = validateTwinRequest(rawBody);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  try {
    const city = await getCityPollutionSnapshot(parsed.data.cityId);
    const comparison = calculateExposureDigitalTwin(city, parsed.data.input);
    return NextResponse.json({ comparison, city });
  } catch (err) {
    return serverErrorResponse('Failed to compute exposure simulation', err);
  }
}
