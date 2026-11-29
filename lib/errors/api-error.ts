/**
 * Typed API Error Utilities & Safe HTTP Response Helpers.
 *
 * Ensures API route handlers format validation, rate-limit, and unexpected
 * server errors consistently without leaking stack traces, upstream error
 * messages, or secrets to clients. Unexpected errors are logged server-side.
 */

import { NextResponse } from 'next/server';

export type ApiErrorCode = 'BAD_REQUEST' | 'RATE_LIMITED' | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode;
  fieldErrors?: Record<string, string>;
}

export function badRequestResponse(
  message: string,
  fieldErrors?: Record<string, string>
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: message,
      code: 'BAD_REQUEST',
      ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
    },
    { status: 400 }
  );
}

export function rateLimitResponse(retryAfterSec: number): NextResponse<ApiErrorBody> {
  const safeRetry = Math.max(1, Math.ceil(retryAfterSec));
  return NextResponse.json(
    {
      error: 'Rate limit exceeded. Please wait a moment before retrying.',
      code: 'RATE_LIMITED',
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(safeRetry),
      },
    }
  );
}

/**
 * 500 response with a caller-chosen public message. The underlying error is
 * logged (name + message only) but never serialized into the response body.
 */
export function serverErrorResponse(message: string, err?: unknown): NextResponse<ApiErrorBody> {
  if (err !== undefined) {
    const summary = err instanceof Error ? `${err.name}: ${err.message}` : typeof err === 'string' ? err : 'Non-Error thrown';
    console.error(`[api] ${message} — ${summary}`);
  }
  return NextResponse.json({ error: message, code: 'INTERNAL_ERROR' }, { status: 500 });
}
