/**
 * Shared request pipeline for HawaIQ API routes:
 *   per-IP rate limit → JSON body parse → schema validation → handler → safe errors.
 *
 * Each route declares only what differs (bucket, limit, validator, handler),
 * so security behaviour cannot drift between endpoints.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { badRequestResponse, rateLimitResponse, serverErrorResponse } from '@/lib/errors/api-error';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import type { ValidationResult } from '@/lib/validation/schemas';

/** Returns a 429 response if `req` exceeds `limitPerMinute` for `bucket`, else `null`. */
export function enforceRateLimit(req: NextRequest, bucket: string, limitPerMinute: number): NextResponse | null {
  const rate = checkRateLimit(getClientIp(req.headers, bucket), limitPerMinute);
  return rate.allowed ? null : rateLimitResponse(rate.retryAfterSec);
}

interface JsonPostRoute<TInput, TOutput> {
  /** Rate-limit bucket name (one bucket per endpoint). */
  bucket: string;
  /** Read lazily so env changes apply without a restart in tests. */
  limitPerMinute: () => number;
  validate: (body: unknown) => ValidationResult<TInput>;
  handle: (input: TInput) => Promise<TOutput> | TOutput;
  /** Public message for unexpected failures (details are logged, not returned). */
  failureMessage: string;
}

export function createJsonPostHandler<TInput, TOutput>(route: JsonPostRoute<TInput, TOutput>) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    const limited = enforceRateLimit(req, route.bucket, route.limitPerMinute());
    if (limited) return limited;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return badRequestResponse('Invalid JSON payload');
    }

    const parsed = route.validate(rawBody);
    if (!parsed.ok) {
      return badRequestResponse(parsed.error, parsed.fieldErrors);
    }

    try {
      return NextResponse.json(await route.handle(parsed.data));
    } catch (err) {
      return serverErrorResponse(route.failureMessage, err);
    }
  };
}
