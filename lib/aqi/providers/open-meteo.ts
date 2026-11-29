/**
 * Open-Meteo Air Quality API adapter (Copernicus CAMS, no key required).
 *
 * `parseOpenMeteoResponse` is pure: untrusted JSON in, a validated
 * `CityPollutionSnapshot` (or `null`) out. Missing pollutants fall back to the
 * seed's calibrated baseline; missing hourly values fall back to the current
 * reading; a short hourly series falls back to the diurnal model.
 */

import { isRecord, readFiniteNumber, readNumberArray } from '@/lib/validation/guards';
import { assembleCitySnapshot, buildDiurnalHourlyProfile, type CitySeed } from '../cities';
import { compositeAqi } from '../epa';
import type { CityPollutionSnapshot, HourlyAqiPoint } from '../types';
import { fetchJsonWithTimeout, round1 } from './http';

const HOURS_PER_DAY = 24;

export function buildOpenMeteoUrl(seed: CitySeed): string {
  const tz = encodeURIComponent(seed.timezone || 'UTC');
  return `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${seed.at.lat}&longitude=${seed.at.lon}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,us_aqi&hourly=pm10,pm2_5,nitrogen_dioxide,ozone,us_aqi&timezone=${tz}&forecast_days=1`;
}

interface CurrentReadings {
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
}

/** Convective mixing-height approximation used when the provider gives none. */
function boundaryLayerMetersAt(hour: number): number {
  return 400 + Math.round(900 * Math.sin((Math.max(0, hour - 6) / 16) * Math.PI));
}

function parseHourlySeries(
  hourlyRaw: unknown,
  seed: CitySeed,
  current: CurrentReadings
): HourlyAqiPoint[] | null {
  if (!isRecord(hourlyRaw) || !Array.isArray(hourlyRaw.time) || !Array.isArray(hourlyRaw.pm2_5)) return null;
  if (hourlyRaw.time.length < HOURS_PER_DAY) return null;

  const time: unknown[] = hourlyRaw.time;
  const pm25 = readNumberArray(hourlyRaw, 'pm2_5') ?? [];
  const pm10 = readNumberArray(hourlyRaw, 'pm10') ?? [];
  const no2 = readNumberArray(hourlyRaw, 'nitrogen_dioxide') ?? [];
  const o3 = readNumberArray(hourlyRaw, 'ozone') ?? [];
  const usAqi = readNumberArray(hourlyRaw, 'us_aqi') ?? [];

  return time.slice(0, HOURS_PER_DAY).map((isoTime, idx): HourlyAqiPoint => {
    const hPm25 = round1(pm25[idx] ?? current.pm25);
    const hPm10 = round1(pm10[idx] ?? current.pm10);
    const hNo2 = round1(no2[idx] ?? current.no2);
    const hO3 = round1(o3[idx] ?? current.o3);
    const providerAqi = usAqi[idx];
    return {
      hour: idx,
      timestamp: String(isoTime),
      label: `${String(idx).padStart(2, '0')}:00`,
      aqi: providerAqi !== undefined ? Math.round(providerAqi) : compositeAqi(hPm25, hPm10, hNo2, hO3).aqi,
      pm25: hPm25,
      pm10: hPm10,
      no2: hNo2,
      o3: hO3,
      windKph: seed.baseWindKph,
      humidityPct: seed.baseHumidityPct,
      boundaryLayerMeters: boundaryLayerMetersAt(idx),
    };
  });
}

export function parseOpenMeteoResponse(
  payload: unknown,
  seed: CitySeed,
  now: Date
): CityPollutionSnapshot | null {
  if (!isRecord(payload) || !isRecord(payload.current)) return null;
  const cur = payload.current;
  const rawPm25 = readFiniteNumber(cur, 'pm2_5');
  const rawPm10 = readFiniteNumber(cur, 'pm10');
  // Without at least one particulate reading the response is not useful as "live".
  if (rawPm25 === undefined && rawPm10 === undefined) return null;

  const current: CurrentReadings = {
    pm25: round1(rawPm25 ?? seed.basePm25),
    pm10: round1(rawPm10 ?? seed.basePm10),
    no2: round1(readFiniteNumber(cur, 'nitrogen_dioxide') ?? seed.baseNo2),
    o3: round1(readFiniteNumber(cur, 'ozone') ?? seed.baseO3),
  };
  const computed = compositeAqi(current.pm25, current.pm10, current.no2, current.o3);
  const providerAqi = readFiniteNumber(cur, 'us_aqi');
  const aqi = providerAqi !== undefined && providerAqi > 0 ? Math.round(providerAqi) : computed.aqi;
  const hourly =
    parseHourlySeries(payload.hourly, seed, current) ??
    buildDiurnalHourlyProfile(seed, current.pm25, current.pm10, now);

  return assembleCitySnapshot(seed, {
    readings: { aqi, dominantPollutant: computed.dominantPollutant, ...current },
    hourly,
    source: {
      provider: 'open-meteo-live',
      label: 'Open-Meteo Air Quality API (Copernicus CAMS Live)',
      url: 'https://open-meteo.com/en/docs/air-quality-api',
      fetchedAt: now.toISOString(),
      isLive: true,
      stationNote: `${seed.stationNote} · Live CAMS / Open-Meteo telemetry`,
    },
  });
}

export async function fetchFromOpenMeteo(seed: CitySeed): Promise<CityPollutionSnapshot | null> {
  const payload = await fetchJsonWithTimeout(buildOpenMeteoUrl(seed), {
    headers: { Accept: 'application/json' },
    next: { revalidate: 300 },
  });
  return parseOpenMeteoResponse(payload, seed, new Date());
}
