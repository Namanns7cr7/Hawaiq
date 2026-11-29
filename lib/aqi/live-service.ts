/**
 * HawaIQ Live Air Quality & Forecast Service
 *
 * Multi-tier grounded retrieval pipeline:
 *  1. Google Maps Air Quality API when GOOGLE_MAPS_AIR_QUALITY_API_KEY is configured.
 *  2. Open-Meteo Air Quality API (Copernicus CAMS, real-time, no key required).
 *  3. Calibrated deterministic diurnal reference baseline (offline / sandbox fallback).
 *
 * Provider parsing lives in `./providers/*`; this module owns only the
 * provider order and an in-memory TTL cache so upstream APIs are never spammed.
 */

import { getAqiCacheTtlMs, getGoogleAirQualityKey } from '@/lib/config/env';
import { GLOBAL_CITY_SEEDS, buildCalibratedCitySnapshot, getCitySeedById, type CitySeed } from './cities';
import { fetchFromGoogleAirQuality } from './providers/google-air-quality';
import { fetchFromOpenMeteo } from './providers/open-meteo';
import type { CityPollutionSnapshot } from './types';

interface CacheEntry {
  snapshot: CityPollutionSnapshot;
  expiresAt: number;
}

const CITY_CACHE = new Map<string, CacheEntry>();

function readCache(cityId: string, nowMs: number): CityPollutionSnapshot | null {
  const cached = CITY_CACHE.get(cityId);
  return cached && cached.expiresAt > nowMs ? cached.snapshot : null;
}

function writeCache(snapshot: CityPollutionSnapshot, nowMs: number): void {
  CITY_CACHE.set(snapshot.id, { snapshot, expiresAt: nowMs + getAqiCacheTtlMs() });
}

async function fetchLiveSnapshot(seed: CitySeed): Promise<CityPollutionSnapshot | null> {
  const googleKey = getGoogleAirQualityKey();
  const fromGoogle = googleKey ? await fetchFromGoogleAirQuality(seed, googleKey) : null;
  return fromGoogle ?? (await fetchFromOpenMeteo(seed));
}

/** Retrieve a single city's air quality snapshot (cached + live API + deterministic fallback). */
export async function getCityPollutionSnapshot(
  cityId: string,
  options: { forceRefresh?: boolean; allowNetwork?: boolean } = {}
): Promise<CityPollutionSnapshot> {
  const seed = getCitySeedById(cityId) ?? GLOBAL_CITY_SEEDS[0];
  const nowMs = Date.now();
  const cached = options.forceRefresh ? null : readCache(seed.id, nowMs);
  if (cached) return cached;

  const live = (options.allowNetwork ?? true) ? await fetchLiveSnapshot(seed) : null;
  const snapshot = live ?? buildCalibratedCitySnapshot(seed);
  writeCache(snapshot, nowMs);
  return snapshot;
}

/**
 * Retrieve all global cities for the 3D globe overlay.
 * Fetches live telemetry for the focus city only and combines it with cached
 * or calibrated snapshots for the rest, so the globe renders without 28
 * blocking upstream round-trips.
 */
export async function getAllCitiesPollutionSnapshots(
  focusCityId = 'delhi',
  options: { allowNetwork?: boolean } = {}
): Promise<CityPollutionSnapshot[]> {
  const focus = await getCityPollutionSnapshot(focusCityId, options);
  return GLOBAL_CITY_SEEDS.map((seed) => {
    if (seed.id === focus.id) return focus;
    const nowMs = Date.now();
    const cached = readCache(seed.id, nowMs);
    if (cached) return cached;
    const snapshot = buildCalibratedCitySnapshot(seed);
    writeCache(snapshot, nowMs);
    return snapshot;
  });
}
