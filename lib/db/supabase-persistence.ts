/**
 * HawaIQ Independent Supabase PostgreSQL Persistence Layer
 *
 * Uses Supabase REST / PostgREST when NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) are configured
 * in HawaIQ's isolated environment. Falls back seamlessly to an in-memory store
 * so local development, unit tests, and zero-secret previews work without failure.
 *
 * Schema: `database/schema.sql`.
 */

import { getSupabaseConfig } from '@/lib/config/env';

const SUPABASE_TIMEOUT_MS = 4000;

interface StoredHouseholdProfile {
  householdKey: string;
  defaultCityId: string;
  members: string[];
  constraints: Record<string, unknown>;
  updatedAt: string;
}

const MEMORY_PROFILES = new Map<string, StoredHouseholdProfile>();

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig().isConfigured;
}

export async function saveHouseholdProfile(profile: StoredHouseholdProfile): Promise<{
  persistedTo: 'supabase-postgres' | 'memory-store';
  profile: StoredHouseholdProfile;
}> {
  MEMORY_PROFILES.set(profile.householdKey, profile);

  const { url, key } = getSupabaseConfig();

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
        signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
      });
      if (res.ok) {
        return { persistedTo: 'supabase-postgres', profile };
      }
    } catch {
      // Network failure or timeout: fall back to in-memory persistence
    }
  }

  return { persistedTo: 'memory-store', profile };
}

/** Reads come from the in-process store, which every successful or failed save also updates. */
export function getHouseholdProfile(householdKey: string): StoredHouseholdProfile | null {
  return MEMORY_PROFILES.get(householdKey) ?? null;
}
