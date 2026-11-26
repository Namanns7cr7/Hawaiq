-- =============================================================================
-- HawaIQ Independent Supabase PostgreSQL Schema
-- Isolated from Carbonexo. Run in a dedicated HawaIQ Supabase project.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Household Family Profiles & Routine Constraints
CREATE TABLE IF NOT EXISTS hawaiq_family_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_key TEXT NOT NULL UNIQUE,
  default_city_id TEXT NOT NULL DEFAULT 'delhi',
  members JSONB NOT NULL DEFAULT '["adult","child","senior"]'::jsonb,
  constraints JSONB NOT NULL DEFAULT '{
    "schoolRun": true,
    "officeCommute": true,
    "commuteMode": "transit-ac",
    "outdoorExerciseMinutes": 45,
    "hasHepaPurifier": true,
    "availableMask": "kn95-kf94",
    "naturalVentilationPreferred": false
  }'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Cached City Air Quality & 24-Hour Forecast Snapshots
CREATE TABLE IF NOT EXISTS hawaiq_aqi_cache (
  city_id TEXT PRIMARY KEY,
  city_name TEXT NOT NULL,
  country_iso TEXT NOT NULL,
  aqi INTEGER NOT NULL,
  pm25 NUMERIC(6,1) NOT NULL,
  pm10 NUMERIC(6,1) NOT NULL,
  payload JSONB NOT NULL,
  provider TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hawaiq_aqi_cache_fetched_at ON hawaiq_aqi_cache (fetched_at DESC);

-- 3. Saved Exposure Digital Twin Scenarios
CREATE TABLE IF NOT EXISTS hawaiq_exposure_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_key TEXT NOT NULL,
  city_id TEXT NOT NULL,
  member_role TEXT NOT NULL,
  baseline_dose_ug NUMERIC(8,1) NOT NULL,
  intervention_dose_ug NUMERIC(8,1) NOT NULL,
  reduction_pct NUMERIC(5,1) NOT NULL,
  scenario_input JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Grounded AI Assistant Tool-Execution Audit Ledger
CREATE TABLE IF NOT EXISTS hawaiq_assistant_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id TEXT NOT NULL,
  user_query TEXT NOT NULL,
  tool_calls JSONB NOT NULL,
  model_engine TEXT NOT NULL,
  no_invented_aqi BOOLEAN NOT NULL DEFAULT true,
  no_medical_claims BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
