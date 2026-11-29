import { NextRequest, NextResponse } from 'next/server';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { calculateHomeAirLab } from '@/lib/home-lab/indoor-air-lab';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validateHomeLabRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'home-lab'), getApiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return badRequestResponse('Invalid JSON payload');
  }

  const parsed = validateHomeLabRequest(rawBody);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  try {
    const result = calculateHomeAirLab(parsed.data);
    return NextResponse.json({ result });
  } catch (err) {
    return serverErrorResponse('Failed to calculate Home Air Lab scenario', err);
  }
}
