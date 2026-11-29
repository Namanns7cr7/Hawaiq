/**
 * Centralized Server Environment & Application Configuration.
 *
 * Keeps all `process.env` reads and numeric clamping in one typed module so
 * API routes, AI clients, and telemetry services share consistent defaults
 * and never leak server-only credentials to client components.
 */

export interface GeminiServerConfig {
  apiKey: string | undefined;
  projectId: string | undefined;
  location: string;
  model: string;
}

export interface SupabaseServerConfig {
  url: string | undefined;
  key: string | undefined;
  isConfigured: boolean;
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

/** Cache TTL (ms) for live city air-quality snapshots (default 300s). */
export function getAqiCacheTtlMs(): number {
  return parseBoundedInt(process.env.AQI_CACHE_TTL_SECONDS, 300, 15, 3600) * 1000;
}

/** Per-IP 60-second request cap for `/api/assistant` and `/api/planner` AI routes. */
export function getAiRateLimitPerMinute(): number {
  return parseBoundedInt(process.env.AI_RATE_LIMIT_PER_MINUTE, 60, 5, 600);
}

/** Per-IP 60-second request cap for deterministic API routes (`/api/aqi`, `/api/twin`, `/api/home-lab`, `/api/profile`). */
export function getApiRateLimitPerMinute(): number {
  return parseBoundedInt(process.env.API_RATE_LIMIT_PER_MINUTE, 120, 10, 1200);
}

/** Server-side Gemini / Vertex AI configuration. Never import this file into Client Components. */
export function getGeminiConfig(): GeminiServerConfig {
  return {
    apiKey: process.env.GEMINI_API_KEY?.trim() || undefined,
    projectId: process.env.GOOGLE_CLOUD_PROJECT?.trim() || undefined,
    location: process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'us-central1',
    model: process.env.VERTEX_AI_MODEL?.trim() || 'gemini-2.5-flash',
  };
}

/** Optional Google Maps Air Quality API key (server-side only). */
export function getGoogleAirQualityKey(): string | undefined {
  return process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY?.trim() || undefined;
}

/** Independent Supabase PostgreSQL REST configuration (optional). */
export function getSupabaseConfig(): SupabaseServerConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || undefined;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    undefined;
  return {
    url,
    key,
    isConfigured: Boolean(url && key),
  };
}
