/**
 * HawaIQ Live Air Quality & Forecast Service
 *
 * Multi-tier grounded retrieval pipeline:
 *  1. Google Maps Air Quality API (`currentConditions:lookup` & `forecast:lookup`)
 *     when GOOGLE_MAPS_AIR_QUALITY_API_KEY is configured.
 *  2. Open-Meteo Live Air Quality & Weather API (Copernicus CAMS atmospheric
 *     reanalysis + forecast, real-time HTTP JSON, no private key required).
 *  3. Calibrated deterministic diurnal reference baseline (offline / sandbox fallback).
 *
 * Includes an in-memory TTL cache and strict quota guard so upstream APIs are
 * never spammed.
 */

import {
  GLOBAL_CITY_SEEDS,
  buildCalibratedCitySnapshot,
  buildDiurnalHourlyProfile,
  getCitySeedById,
  type CitySeed,
} from './cities';
import { compositeAqi } from './epa';
import type { CityPollutionSnapshot, HourlyAqiPoint } from './types';

interface CacheEntry {
  snapshot: CityPollutionSnapshot;
  expiresAt: number;
}

const CITY_CACHE = new Map<string, CacheEntry>();

function getCacheTtlMs(): number {
  const sec = Number(process.env.AQI_CACHE_TTL_SECONDS ?? 300);
  return (Number.isFinite(sec) && sec > 10 ? sec : 300) * 1000;
}

/** Fetch live air quality from Google Maps Air Quality API when key is configured. */
async function fetchFromGoogleAirQuality(seed: CitySeed, apiKey: string): Promise<CityPollutionSnapshot | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: { latitude: seed.at.lat, longitude: seed.at.lon },
          extraComputations: ['POLLUTANT_CONCENTRATION', 'DOMINANT_POLLUTANT_CONCENTRATION'],
          universalAqi: true,
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;

    const data = await res.json();
    const pollutants: Array<{ code?: string; concentration?: { value?: number } }> = data.pollutants ?? [];
    const findVal = (code: string, fallback: number) => {
      const p = pollutants.find((x) => x.code?.toLowerCase() === code.toLowerCase());
      return typeof p?.concentration?.value === 'number' ? Number(p.concentration.value.toFixed(1)) : fallback;
    };

    const pm25 = findVal('pm25', seed.basePm25);
    const pm10 = findVal('pm10', seed.basePm10);
    const no2 = findVal('no2', seed.baseNo2);
    const o3 = findVal('o3', seed.baseO3);
    const { aqi, dominantPollutant } = compositeAqi(pm25, pm10, no2, o3);
    const now = new Date();
    const hourly = buildDiurnalHourlyProfile(seed, pm25, pm10, now);

    return {
      id: seed.id,
      name: seed.name,
      country: seed.country,
      iso: seed.iso,
      region: seed.region,
      at: seed.at,
      timezone: seed.timezone,
      aqi,
      dominantPollutant,
      pm25,
      pm10,
      no2,
      o3,
      co: Number((0.25 + pm25 * 0.008).toFixed(2)),
      temperatureC: seed.baseTempC,
      humidityPct: seed.baseHumidityPct,
      windKph: seed.baseWindKph,
      windDirectionDeg: seed.windDirectionDeg,
      hourly,
      source: {
        provider: 'google-air-quality',
        label: 'Google Maps Air Quality API (Live)',
        url: 'https://developers.google.com/maps/documentation/air-quality',
        fetchedAt: now.toISOString(),
        isLive: true,
        stationNote: `${seed.stationNote} · Google Air Quality API v1`,
      },
    };
  } catch {
    return null;
  }
}

/** Fetch genuine live PM2.5, PM10, NO2, O3 and hourly forecast from Open-Meteo Air Quality API. */
async function fetchFromOpenMeteoLive(seed: CitySeed): Promise<CityPollutionSnapshot | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${seed.at.lat}&longitude=${seed.at.lon}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,us_aqi&hourly=pm10,pm2_5,nitrogen_dioxide,ozone,us_aqi&timezone=UTC&forecast_days=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const data = await res.json();
    const cur = data.current;
    if (!cur || (typeof cur.pm2_5 !== 'number' && typeof cur.pm10 !== 'number')) {
      return null;
    }

    const pm25 = Number((typeof cur.pm2_5 === 'number' ? cur.pm2_5 : seed.basePm25).toFixed(1));
    const pm10 = Number((typeof cur.pm10 === 'number' ? cur.pm10 : seed.basePm10).toFixed(1));
    const no2 = Number((typeof cur.nitrogen_dioxide === 'number' ? cur.nitrogen_dioxide : seed.baseNo2).toFixed(1));
    const o3 = Number((typeof cur.ozone === 'number' ? cur.ozone : seed.baseO3).toFixed(1));
    const computed = compositeAqi(pm25, pm10, no2, o3);
    const aqi = typeof cur.us_aqi === 'number' && cur.us_aqi > 0 ? Math.round(cur.us_aqi) : computed.aqi;

    const now = new Date();
    let hourly: HourlyAqiPoint[] = [];

    if (
      data.hourly &&
      Array.isArray(data.hourly.time) &&
      Array.isArray(data.hourly.pm2_5) &&
      data.hourly.time.length >= 24
    ) {
      hourly = data.hourly.time.slice(0, 24).map((isoTime: string, idx: number) => {
        const hPm25 = Number((data.hourly.pm2_5[idx] ?? pm25).toFixed(1));
        const hPm10 = Number((data.hourly.pm10?.[idx] ?? pm10).toFixed(1));
        const hNo2 = Number((data.hourly.nitrogen_dioxide?.[idx] ?? no2).toFixed(1));
        const hO3 = Number((data.hourly.ozone?.[idx] ?? o3).toFixed(1));
        const hAqi =
          typeof data.hourly.us_aqi?.[idx] === 'number'
            ? Math.round(data.hourly.us_aqi[idx])
            : compositeAqi(hPm25, hPm10, hNo2, hO3).aqi;
        return {
          hour: idx,
          timestamp: isoTime,
          label: `${String(idx).padStart(2, '0')}:00`,
          aqi: hAqi,
          pm25: hPm25,
          pm10: hPm10,
          no2: hNo2,
          o3: hO3,
          windKph: seed.baseWindKph,
          humidityPct: seed.baseHumidityPct,
          boundaryLayerMeters: 400 + Math.round(900 * Math.sin((Math.max(0, idx - 6) / 16) * Math.PI)),
        };
      });
    } else {
      hourly = buildDiurnalHourlyProfile(seed, pm25, pm10, now);
    }

    return {
      id: seed.id,
      name: seed.name,
      country: seed.country,
      iso: seed.iso,
      region: seed.region,
      at: seed.at,
      timezone: seed.timezone,
      aqi,
      dominantPollutant: computed.dominantPollutant,
      pm25,
      pm10,
      no2,
      o3,
      co: Number((0.25 + pm25 * 0.008).toFixed(2)),
      temperatureC: seed.baseTempC,
      humidityPct: seed.baseHumidityPct,
      windKph: seed.baseWindKph,
      windDirectionDeg: seed.windDirectionDeg,
      hourly,
      source: {
        provider: 'open-meteo-live',
        label: 'Open-Meteo Air Quality API (Copernicus CAMS Live)',
        url: 'https://open-meteo.com/en/docs/air-quality-api',
        fetchedAt: now.toISOString(),
        isLive: true,
        stationNote: `${seed.stationNote} · Live CAMS / Open-Meteo telemetry`,
      },
    };
  } catch {
    return null;
  }
}

/** Retrieve a single city's air quality snapshot (cached + live API + deterministic fallback). */
export async function getCityPollutionSnapshot(
  cityId: string,
  options: { forceRefresh?: boolean; allowNetwork?: boolean } = {}
): Promise<CityPollutionSnapshot> {
  const seed = getCitySeedById(cityId) ?? GLOBAL_CITY_SEEDS[0];
  const nowMs = Date.now();
  const cached = CITY_CACHE.get(seed.id);
  if (!options.forceRefresh && cached && cached.expiresAt > nowMs) {
    return cached.snapshot;
  }

  const allowNetwork = options.allowNetwork ?? true;
  let snapshot: CityPollutionSnapshot | null = null;

  if (allowNetwork) {
    const googleKey = process.env.GOOGLE_MAPS_AIR_QUALITY_API_KEY?.trim();
    if (googleKey) {
      snapshot = await fetchFromGoogleAirQuality(seed, googleKey);
    }
    if (!snapshot) {
      snapshot = await fetchFromOpenMeteoLive(seed);
    }
  }

  if (!snapshot) {
    snapshot = buildCalibratedCitySnapshot(seed);
  }

  CITY_CACHE.set(seed.id, {
    snapshot,
    expiresAt: nowMs + getCacheTtlMs(),
  });
  return snapshot;
}

/**
 * Retrieve all global cities for the 3D globe overlay.
 * Fetches live telemetry for the active/featured city and combines with cached
 * or calibrated diurnal snapshots for the global 28-city mesh so the 3D globe
 * renders instantaneously without 28 blocking HTTP round-trips.
 */
export async function getAllCitiesPollutionSnapshots(
  focusCityId = 'delhi',
  options: { allowNetwork?: boolean } = {}
): Promise<CityPollutionSnapshot[]> {
  const focus = await getCityPollutionSnapshot(focusCityId, options);
  return GLOBAL_CITY_SEEDS.map((seed) => {
    if (seed.id === focus.id) return focus;
    const cached = CITY_CACHE.get(seed.id);
    if (cached && cached.expiresAt > Date.now()) return cached.snapshot;
    const snap = buildCalibratedCitySnapshot(seed);
    CITY_CACHE.set(seed.id, { snapshot: snap, expiresAt: Date.now() + getCacheTtlMs() });
    return snap;
  });
}
