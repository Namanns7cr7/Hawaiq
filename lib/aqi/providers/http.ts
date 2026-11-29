/**
 * Bounded JSON fetch for upstream air-quality providers.
 *
 * Returns `null` on timeout, network failure, non-2xx status, or unparseable
 * JSON, so adapters only ever deal with "valid JSON (unknown shape)" or
 * "nothing". The abort timer is always cleared, including on failure.
 */

export const PROVIDER_TIMEOUT_MS = 4500;

export async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit & { next?: { revalidate?: number } },
  timeoutMs = PROVIDER_TIMEOUT_MS
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Round to one decimal place (the precision providers and the UI use for µg/m³). */
export function round1(value: number): number {
  return Number(value.toFixed(1));
}
