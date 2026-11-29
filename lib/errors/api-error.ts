/**
 * Typed API Error Utilities & Safe HTTP Response Helpers.
 *
 * Ensures API route handlers format validation, rate-limit, and unexpected
 * server errors consistently without leaking stack traces or secrets.
 */

import { NextResponse } from 'next/server';

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode;
  detail?: string;
  fieldErrors?: Record<string, string>;
}

export class AppValidationError extends Error {
  readonly code: ApiErrorCode = 'BAD_REQUEST';
  readonly fieldErrors?: Record<string, string>;

  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'AppValidationError';
    this.fieldErrors = fieldErrors;
  }
}

export function formatErrorDetail(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  if (typeof err === 'string') {
    return err;
  }
  return 'Unknown error';
}

export function badRequestResponse(
  message: string,
  fieldErrors?: Record<string, string>,
  detail?: string
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: message,
      code: 'BAD_REQUEST',
      ...(detail ? { detail } : {}),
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

export function serverErrorResponse(
  message: string,
  err?: unknown
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      error: message,
      code: 'INTERNAL_ERROR',
      ...(err !== undefined ? { detail: formatErrorDetail(err) } : {}),
    },
    { status: 500 }
  );
}
