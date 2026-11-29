/**
 * Google Maps Air Quality API adapter (`currentConditions:lookup`).
 *
 * Only used when GOOGLE_MAPS_AIR_QUALITY_API_KEY is configured. Pollutants are
 * matched by code; any missing or non-numeric concentration falls back to the
 * seed's calibrated baseline. The hourly curve is modelled from the reading.
 */

import { isFiniteNumber, isRecord } from '@/lib/validation/guards';
import { assembleCitySnapshot, buildDiurnalHourlyProfile, type CitySeed } from '../cities';
import { compositeAqi } from '../epa';
import type { CityPollutionSnapshot } from '../types';
import { fetchJsonWithTimeout, round1 } from './http';

const ENDPOINT = 'https://airquality.googleapis.com/v1/currentConditions:lookup';

function readPollutant(pollutants: unknown[], code: string): number | undefined {
  const wanted = code.toLowerCase();
  const match = pollutants.find(
    (p): p is Record<string, unknown> =>
      isRecord(p) && typeof p.code === 'string' && p.code.toLowerCase() === wanted
  );
  if (!match || !isRecord(match.concentration)) return undefined;
  const value = match.concentration.value;
  return isFiniteNumber(value) ? round1(value) : undefined;
}

export function parseGoogleAirQualityResponse(
  payload: unknown,
  seed: CitySeed,
  now: Date
): CityPollutionSnapshot | null {
  if (!isRecord(payload)) return null;
  const pollutants: unknown[] = Array.isArray(payload.pollutants) ? payload.pollutants : [];

  const pm25 = readPollutant(pollutants, 'pm25') ?? seed.basePm25;
  const pm10 = readPollutant(pollutants, 'pm10') ?? seed.basePm10;
  const no2 = readPollutant(pollutants, 'no2') ?? seed.baseNo2;
  const o3 = readPollutant(pollutants, 'o3') ?? seed.baseO3;
  const { aqi, dominantPollutant } = compositeAqi(pm25, pm10, no2, o3);

  return assembleCitySnapshot(seed, {
    readings: { aqi, dominantPollutant, pm25, pm10, no2, o3 },
    hourly: buildDiurnalHourlyProfile(seed, pm25, pm10, now),
    source: {
      provider: 'google-air-quality',
      label: 'Google Maps Air Quality API (Live)',
      url: 'https://developers.google.com/maps/documentation/air-quality',
      fetchedAt: now.toISOString(),
      isLive: true,
      stationNote: `${seed.stationNote} · Google Air Quality API v1`,
    },
  });
}

export async function fetchFromGoogleAirQuality(
  seed: CitySeed,
  apiKey: string
): Promise<CityPollutionSnapshot | null> {
  const payload = await fetchJsonWithTimeout(`${ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      location: { latitude: seed.at.lat, longitude: seed.at.lon },
      extraComputations: ['POLLUTANT_CONCENTRATION', 'DOMINANT_POLLUTANT_CONCENTRATION'],
      universalAqi: true,
    }),
  });
  return parseGoogleAirQualityResponse(payload, seed, new Date());
}
