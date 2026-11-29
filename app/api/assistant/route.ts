import { NextRequest, NextResponse } from 'next/server';
import { runHawaIQAssistant } from '@/lib/ai/hawaiq-assistant';
import { getAiRateLimitPerMinute } from '@/lib/config/env';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validateAssistantRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'assistant'), getAiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return badRequestResponse('Invalid JSON payload');
  }

  const parsed = validateAssistantRequest(rawBody);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  try {
    const response = await runHawaIQAssistant({
      message: parsed.data.message,
      cityId: parsed.data.cityId,
      profile: parsed.data.profile,
      budgetInr: parsed.data.budgetInr,
    });
    return NextResponse.json(response);
  } catch (err) {
    return serverErrorResponse('Assistant processing failed', err);
  }
}
