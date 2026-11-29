import { NextRequest, NextResponse } from 'next/server';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { getAiRateLimitPerMinute } from '@/lib/config/env';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { generateGroundedFamilyRoutinePlan } from '@/lib/planner/family-routine-planner';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validatePlannerRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'planner'), getAiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return badRequestResponse('Invalid JSON payload');
  }

  const parsed = validatePlannerRequest(rawBody);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  try {
    const city = await getCityPollutionSnapshot(parsed.data.cityId);
    const plan = await generateGroundedFamilyRoutinePlan(city, {
      cityId: city.id,
      members: parsed.data.members,
      constraints: parsed.data.constraints,
    });
    return NextResponse.json({ plan, city });
  } catch (err) {
    return serverErrorResponse('Failed to generate routine plan', err);
  }
}
