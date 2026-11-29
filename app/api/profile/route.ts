import { NextRequest, NextResponse } from 'next/server';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import {
  getHouseholdProfile,
  isSupabaseConfigured,
  saveHouseholdProfile,
} from '@/lib/db/supabase-persistence';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { validateProfileRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'profile-get'), getApiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  const { searchParams } = new URL(req.url);
  const rawKey = searchParams.get('householdKey') || 'default-household';
  const key = rawKey.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80) || 'default-household';

  try {
    const profile = await getHouseholdProfile(key);
    return NextResponse.json({
      supabaseConfigured: isSupabaseConfigured(),
      profile,
    });
  } catch (err) {
    return serverErrorResponse('Failed to retrieve household profile', err);
  }
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(getClientIp(req.headers, 'profile-post'), getApiRateLimitPerMinute());
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSec);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return badRequestResponse('Invalid JSON payload');
  }

  const parsed = validateProfileRequest(rawBody);
  if (!parsed.ok) {
    return badRequestResponse(parsed.error, parsed.fieldErrors);
  }

  try {
    const saved = await saveHouseholdProfile({
      householdKey: parsed.data.householdKey,
      defaultCityId: parsed.data.defaultCityId,
      members: parsed.data.members,
      constraints: parsed.data.constraints,
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json(saved);
  } catch (err) {
    return serverErrorResponse('Failed to save household profile', err);
  }
}
