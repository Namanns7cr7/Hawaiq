import { NextResponse, type NextRequest } from 'next/server';
import { getApiRateLimitPerMinute } from '@/lib/config/env';
import {
  getHouseholdProfile,
  isSupabaseConfigured,
  saveHouseholdProfile,
} from '@/lib/db/supabase-persistence';
import { createJsonPostHandler, enforceRateLimit } from '@/lib/http/route-handler';
import { sanitizeHouseholdKey, validateProfileRequest } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

export function GET(req: NextRequest): NextResponse {
  const limited = enforceRateLimit(req, 'profile-get', getApiRateLimitPerMinute());
  if (limited) return limited;

  const key = sanitizeHouseholdKey(new URL(req.url).searchParams.get('householdKey'));
  return NextResponse.json({
    supabaseConfigured: isSupabaseConfigured(),
    profile: getHouseholdProfile(key),
  });
}

export const POST = createJsonPostHandler({
  bucket: 'profile-post',
  limitPerMinute: getApiRateLimitPerMinute,
  validate: validateProfileRequest,
  handle: (input) => saveHouseholdProfile({ ...input, updatedAt: new Date().toISOString() }),
  failureMessage: 'Failed to save household profile',
});
