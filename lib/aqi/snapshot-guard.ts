/**
 * Runtime validation for `CityPollutionSnapshot` payloads received over HTTP
 * (e.g. `/api/aqi` in the browser). A snapshot that fails these checks is
 * dropped rather than rendered, so the UI never shows NaN AQI or a broken chart.
 */

import { isFiniteNumber, isRecord } from '@/lib/validation/guards';
import type { CityPollutionSnapshot, HourlyAqiPoint } from './types';

const DOMINANT_POLLUTANTS = new Set(['PM2.5', 'PM10', 'NO2', 'O3']);

function isHourlyPoint(value: unknown): value is HourlyAqiPoint {
  return (
    isRecord(value) &&
    isFiniteNumber(value.hour) &&
    typeof value.label === 'string' &&
    isFiniteNumber(value.aqi) &&
    isFiniteNumber(value.pm25) &&
    isFiniteNumber(value.pm10)
  );
}

function isSource(value: unknown): value is CityPollutionSnapshot['source'] {
  return (
    isRecord(value) &&
    typeof value.provider === 'string' &&
    typeof value.label === 'string' &&
    typeof value.isLive === 'boolean'
  );
}

const isNonNegative = (value: unknown): boolean => isFiniteNumber(value) && value >= 0;

function isLatLon(value: unknown): boolean {
  return isRecord(value) && isFiniteNumber(value.lat) && isFiniteNumber(value.lon);
}

export function isCityPollutionSnapshot(value: unknown): value is CityPollutionSnapshot {
  if (!isRecord(value)) return false;
  const { id, name, hourly, dominantPollutant } = value;
  return (
    typeof id === 'string' &&
    typeof name === 'string' &&
    [value.aqi, value.pm25, value.pm10].every(isNonNegative) &&
    typeof dominantPollutant === 'string' &&
    DOMINANT_POLLUTANTS.has(dominantPollutant) &&
    isLatLon(value.at) &&
    Array.isArray(hourly) &&
    hourly.every(isHourlyPoint) &&
    isSource(value.source)
  );
}

/** Keep only well-formed snapshots from an untrusted array. */
export function parseSnapshotList(value: unknown): CityPollutionSnapshot[] {
  return Array.isArray(value) ? value.filter(isCityPollutionSnapshot) : [];
}

export interface AqiRefreshResult {
  /** Validated snapshots returned by the API (possibly empty). */
  snapshots: CityPollutionSnapshot[];
  fetchedAt: string;
}

/** Validate a `/api/aqi` body. Accepts `{ cities: [...] }` or `{ activeCity }`; drops malformed snapshots. */
export function parseAqiApiResponse(data: unknown, now = new Date()): AqiRefreshResult | null {
  if (!isRecord(data)) return null;
  const listed = parseSnapshotList(data.cities);
  const snapshots =
    listed.length > 0 ? listed : isCityPollutionSnapshot(data.activeCity) ? [data.activeCity] : [];
  return {
    snapshots,
    fetchedAt: typeof data.fetchedAt === 'string' ? data.fetchedAt : now.toISOString(),
  };
}

/** Replace cities by id; cities absent from `updates` keep their previous snapshot. */
export function mergeCitySnapshots(
  prev: CityPollutionSnapshot[],
  updates: CityPollutionSnapshot[]
): CityPollutionSnapshot[] {
  if (updates.length === 0) return prev;
  const byId = new Map(updates.map((c) => [c.id, c]));
  return prev.map((c) => byId.get(c.id) ?? c);
}
