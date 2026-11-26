import type { LatLon } from '@/lib/experience/geo';

export type AqiCategoryId =
  | 'good'
  | 'moderate'
  | 'usg'
  | 'unhealthy'
  | 'very-unhealthy'
  | 'hazardous';

export type PollutionLayer = 'aqi' | 'pm25' | 'pm10' | 'smog' | 'none';

export interface AqiBandMeta {
  id: AqiCategoryId;
  label: string;
  shortLabel: string;
  range: [number, number];
  color: string;
  bgSoft: string;
  borderColor: string;
  healthGuidance: string;
  familyGuidance: string;
  /** 0 (degraded smog) .. 1 (clean lush atmosphere) for LivingEarth vitality */
  vitality: number;
  /** 0 (clear) .. 1 (dense aerosol haze) for shader smog uniform */
  smogIntensity: number;
}

export interface HourlyAqiPoint {
  /** Hour offset 0..23 or ISO timestamp */
  hour: number;
  timestamp: string;
  label: string;
  aqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  windKph: number;
  humidityPct: number;
  boundaryLayerMeters: number;
}

export interface CityPollutionSnapshot {
  id: string;
  name: string;
  country: string;
  iso: string;
  region: 'South Asia' | 'East Asia' | 'Southeast Asia' | 'Middle East' | 'Africa' | 'Europe' | 'North America' | 'Latin America' | 'Oceania';
  at: LatLon;
  timezone: string;
  /** US EPA AQI (0 - 500) */
  aqi: number;
  dominantPollutant: 'PM2.5' | 'PM10' | 'NO2' | 'O3';
  /** Micrograms per cubic meter (µg/m³) */
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co: number;
  temperatureC: number;
  humidityPct: number;
  windKph: number;
  windDirectionDeg: number;
  /** 24-hour hourly profile (past/forecast hours) */
  hourly: HourlyAqiPoint[];
  /** Data provenance: live external API vs deterministic fallback */
  source: {
    provider: 'google-air-quality' | 'open-meteo-live' | 'calibrated-reference-baseline';
    label: string;
    url: string;
    fetchedAt: string;
    isLive: boolean;
    stationNote: string;
  };
}

export interface TransboundaryCorridor {
  id: string;
  name: string;
  fromCityId: string;
  toCityId: string;
  from: LatLon;
  to: LatLon;
  description: string;
  dominantAerosol: string;
  color: string;
}
