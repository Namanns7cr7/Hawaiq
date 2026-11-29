/**
 * Security Utilities: Bounded Per-IP Sliding-Window Rate Limiter & Prompt Sanitizer.
 *
 * Replaces global-counter rate limiting so individual clients are throttled fairly
 * with automatic eviction (max 500 tracked keys) to keep memory strictly bounded.
 */

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

interface Bucket {
  timestamps: number[];
  lastSeen: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 500;

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  check(
    key: string,
    limit: number,
    windowMs = DEFAULT_WINDOW_MS,
    now = Date.now()
  ): RateLimitDecision {
    const safeLimit = Math.max(1, Math.floor(limit));
    const cutoff = now - windowMs;
    const normalizedKey = key.trim() || 'anonymous';

    let bucket = this.buckets.get(normalizedKey);
    if (!bucket) {
      if (this.buckets.size >= MAX_TRACKED_KEYS) {
        this.evictOldest(cutoff);
      }
      bucket = { timestamps: [], lastSeen: now };
      this.buckets.set(normalizedKey, bucket);
    }

    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    bucket.lastSeen = now;

    if (bucket.timestamps.length >= safeLimit) {
      const oldestActive = bucket.timestamps[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestActive + windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    bucket.timestamps.push(now);
    return {
      allowed: true,
      remaining: Math.max(0, safeLimit - bucket.timestamps.length),
      retryAfterSec: 0,
    };
  }

  clear(): void {
    this.buckets.clear();
  }

  get size(): number {
    return this.buckets.size;
  }

  private evictOldest(cutoff: number): void {
    this.buckets.forEach((b, k) => {
      if (b.lastSeen < cutoff) {
        this.buckets.delete(k);
      }
    });
    while (this.buckets.size >= MAX_TRACKED_KEYS) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }
}

const sharedLimiter = new SlidingWindowRateLimiter();

export function checkRateLimit(
  clientKey: string,
  limitPerMinute: number,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now()
): RateLimitDecision {
  return sharedLimiter.check(clientKey, limitPerMinute, windowMs, now);
}

/** Extract a safe client identifier from forwarding headers without trusting spoofed formats. */
export function getClientIp(headers: Pick<Headers, 'get'>, scope: string): string {
  const forwarded = headers.get('x-forwarded-for');
  const realIp = headers.get('x-real-ip');
  const rawIp = forwarded ? forwarded.split(',')[0] : realIp;
  const cleaned = (rawIp || 'local').replace(/[^a-zA-Z0-9.:_-]/g, '').slice(0, 64) || 'local';
  return `${scope}:${cleaned}`;
}

/**
 * Strip ASCII control characters and collapse excessive whitespace before embedding
 * user queries into prompt templates or telemetry logs.
 */
export function sanitizeUserPrompt(raw: string, maxLength = 1200): string {
  const stripped = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '‹' : '›'))
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.slice(0, maxLength);
}
