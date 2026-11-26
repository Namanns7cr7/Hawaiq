/**
 * HawaIQ Independent Supabase PostgreSQL Persistence Layer
 *
 * Uses Supabase REST / PostgREST when NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) are configured
 * in HawaIQ's isolated environment. Falls back seamlessly to an in-memory store
 * so local development, unit tests, and zero-secret previews work without failure.
 *
 * Schema SQL is exported in `HAWAIQ_SUPABASE_SCHEMA_SQL` and `database/schema.sql`.
 */

export const HAWAIQ_SUPABASE_SCHEMA_SQL = `-- HawaIQ Independent PostgreSQL Schema (Supabase)
CREATE TABLE IF NOT EXISTS hawaiq_family_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_key TEXT NOT NULL UNIQUE,
  default_city_id TEXT NOT NULL DEFAULT 'delhi',
  members JSONB NOT NULL DEFAULT '["adult","child"]'::jsonb,
  constraints JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hawaiq_aqi_cache (
  city_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  provider TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hawaiq_assistant_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id TEXT NOT NULL,
  user_query TEXT NOT NULL,
  tool_calls JSONB NOT NULL,
  model_engine TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

interface StoredHouseholdProfile {
  householdKey: string;
  defaultCityId: string;
  members: string[];
  constraints: Record<string, unknown>;
  updatedAt: string;
}

const MEMORY_PROFILES = new Map<string, StoredHouseholdProfile>();

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

export async function saveHouseholdProfile(profile: StoredHouseholdProfile): Promise<{
  persistedTo: 'supabase-postgres' | 'memory-store';
  profile: StoredHouseholdProfile;
}> {
  MEMORY_PROFILES.set(profile.householdKey, profile);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (url && key) {
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/hawaiq_family_profiles`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          household_key: profile.householdKey,
          default_city_id: profile.defaultCityId,
          members: profile.members,
          constraints: profile.constraints,
          updated_at: profile.updatedAt,
        }),
      });
      if (res.ok) {
        return { persistedTo: 'supabase-postgres', profile };
      }
    } catch {
      // Fallback to in-memory persistence
    }
  }

  return { persistedTo: 'memory-store', profile };
}

export async function getHouseholdProfile(householdKey: string): Promise<StoredHouseholdProfile | null> {
  return MEMORY_PROFILES.get(householdKey) ?? null;
}
