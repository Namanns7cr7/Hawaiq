/**
 * Deterministic US EPA Air Quality Index (AQI) equations & breakpoint tables.
 *
 * Uses the 2024 revised US EPA PM2.5 breakpoints (effective May 6, 2024:
 * annual standard lowered to 9.0 µg/m³ for AQI 50) and standard US EPA PM10
 * 24-hour breakpoints.
 *
 * Pure functions, zero external dependencies, 100% unit-tested.
 */

import type { AqiBandMeta, AqiCategoryId } from './types';

interface BreakpointRow {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

/** 2024 US EPA PM2.5 (µg/m³, 24-hour average) breakpoints */
const PM25_BREAKPOINTS: BreakpointRow[] = [
  { cLow: 0.0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 400 },
  { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
];

/** US EPA PM10 (µg/m³, 24-hour average) breakpoints */
const PM10_BREAKPOINTS: BreakpointRow[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 504, iLow: 301, iHigh: 400 },
  { cLow: 505, cHigh: 604, iLow: 401, iHigh: 500 },
];

/** WHO 2021 Global Air Quality Guideline 24-hour reference values (µg/m³) */
export const WHO_24H_GUIDELINES = {
  pm25: 15,
  pm10: 45,
  no2: 25,
  o3: 100,
} as const;

function piecewiseAqi(c: number, table: BreakpointRow[], decimals: number): number {
  if (!Number.isFinite(c) || c <= 0) return 0;
  const factor = Math.pow(10, decimals);
  const truncated = Math.floor(c * factor) / factor;

  for (const row of table) {
    if (truncated >= row.cLow && truncated <= row.cHigh) {
      const aqi =
        ((row.iHigh - row.iLow) / (row.cHigh - row.cLow)) * (truncated - row.cLow) + row.iLow;
      return Math.round(aqi);
    }
  }
  const last = table[table.length - 1];
  if (truncated > last.cHigh) return 500;
  return 0;
}

/** Calculate US EPA AQI sub-index from PM2.5 concentration (µg/m³). */
export function pm25ToAqi(pm25UgM3: number): number {
  return piecewiseAqi(pm25UgM3, PM25_BREAKPOINTS, 1);
}

/** Calculate US EPA AQI sub-index from PM10 concentration (µg/m³). */
export function pm10ToAqi(pm10UgM3: number): number {
  return piecewiseAqi(pm10UgM3, PM10_BREAKPOINTS, 0);
}

/** Compute composite US EPA AQI and dominant pollutant from PM2.5 and PM10 (µg/m³). */
export function compositeAqi(pm25: number, pm10: number, no2 = 0, o3 = 0): {
  aqi: number;
  dominantPollutant: 'PM2.5' | 'PM10' | 'NO2' | 'O3';
} {
  const iPm25 = pm25ToAqi(pm25);
  const iPm10 = pm10ToAqi(pm10);
  // Approximate sub-indices for NO2 and O3 (µg/m³) when reported
  const iNo2 = Math.min(500, Math.round((Math.max(0, no2) / 200) * 100));
  const iO3 = Math.min(500, Math.round((Math.max(0, o3) / 140) * 100));

  const entries: { pollutant: 'PM2.5' | 'PM10' | 'NO2' | 'O3'; val: number }[] = [
    { pollutant: 'PM2.5', val: iPm25 },
    { pollutant: 'PM10', val: iPm10 },
    { pollutant: 'NO2', val: iNo2 },
    { pollutant: 'O3', val: iO3 },
  ];
  entries.sort((a, b) => b.val - a.val);
  return {
    aqi: entries[0].val,
    dominantPollutant: entries[0].pollutant,
  };
}

export const AQI_BANDS: Record<AqiCategoryId, AqiBandMeta> = {
  good: {
    id: 'good',
    label: 'Good',
    shortLabel: 'Good',
    range: [0, 50],
    color: '#34d399',
    bgSoft: 'rgba(52, 211, 153, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
    healthGuidance: 'Air quality is clean and poses little or no risk.',
    familyGuidance: 'Ideal window for outdoor family walks, school sports, and cross-ventilating indoor rooms.',
    vitality: 0.92,
    smogIntensity: 0.04,
  },
  moderate: {
    id: 'moderate',
    label: 'Moderate',
    shortLabel: 'Moderate',
    range: [51, 100],
    color: '#fbbf24',
    bgSoft: 'rgba(251, 191, 36, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.35)',
    healthGuidance: 'Acceptable air quality; unusually sensitive individuals should monitor prolonged exertion.',
    familyGuidance: 'Outdoor play and commuting are fine; children with reactive airways should pace intense endurance runs.',
    vitality: 0.68,
    smogIntensity: 0.22,
  },
  usg: {
    id: 'usg',
    label: 'Unhealthy for Sensitive Groups',
    shortLabel: 'Sensitive Groups',
    range: [101, 150],
    color: '#fb923c',
    bgSoft: 'rgba(251, 146, 60, 0.15)',
    borderColor: 'rgba(251, 146, 60, 0.38)',
    healthGuidance: 'Children, older adults, and people with asthma or heart/lung conditions may experience symptoms.',
    familyGuidance: 'Shift children and elders to lower-exertion outdoor windows; close street-facing windows during peak traffic.',
    vitality: 0.44,
    smogIntensity: 0.46,
  },
  unhealthy: {
    id: 'unhealthy',
    label: 'Unhealthy',
    shortLabel: 'Unhealthy',
    range: [151, 200],
    color: '#f87171',
    bgSoft: 'rgba(248, 113, 113, 0.16)',
    borderColor: 'rgba(248, 113, 113, 0.42)',
    healthGuidance: 'Everyone may begin to experience effects; sensitive family members face more serious risk.',
    familyGuidance: 'Move workouts and kids’ play indoors; run HEPA filtration in bedrooms and use N95/KN95 masks for commutes.',
    vitality: 0.24,
    smogIntensity: 0.68,
  },
  'very-unhealthy': {
    id: 'very-unhealthy',
    label: 'Very Unhealthy',
    shortLabel: 'Very Unhealthy',
    range: [201, 300],
    color: '#a78bfa',
    bgSoft: 'rgba(167, 139, 250, 0.16)',
    borderColor: 'rgba(167, 139, 250, 0.42)',
    healthGuidance: 'Health alert: risk of adverse respiratory and cardiovascular effects is elevated for everyone.',
    familyGuidance: 'Avoid outdoor exertion for all family members; keep windows sealed and operate HEPA purifiers continuously.',
    vitality: 0.11,
    smogIntensity: 0.85,
  },
  hazardous: {
    id: 'hazardous',
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    range: [301, 500],
    color: '#fb7185',
    bgSoft: 'rgba(251, 113, 133, 0.18)',
    borderColor: 'rgba(251, 113, 133, 0.48)',
    healthGuidance: 'Emergency conditions: entire household is likely to be affected by severe particulate loading.',
    familyGuidance: 'Stay indoors in a clean-air sanctuary room with sealed gaps and continuous high-CADR HEPA filtration.',
    vitality: 0.03,
    smogIntensity: 0.98,
  },
};

/** Resolve AQI value (0..500) to its US EPA category metadata. */
export function getAqiBand(aqi: number): AqiBandMeta {
  const v = Math.max(0, Math.round(aqi));
  if (v <= 50) return AQI_BANDS.good;
  if (v <= 100) return AQI_BANDS.moderate;
  if (v <= 150) return AQI_BANDS.usg;
  if (v <= 200) return AQI_BANDS.unhealthy;
  if (v <= 300) return AQI_BANDS['very-unhealthy'];
  return AQI_BANDS.hazardous;
}

/** Continuous 0..1 intensity for 3D spike height (square-root scaled so moderate cities remain distinct). */
export function aqiSpikeIntensity(aqi: number, maxAqi = 320): number {
  const clamped = Math.max(0, Math.min(aqi, maxAqi));
  return Math.sqrt(clamped / maxAqi);
}

/** Continuous 0..1 intensity for PM2.5 (µg/m³) spike height. */
export function pm25SpikeIntensity(pm25: number, maxPm25 = 220): number {
  const clamped = Math.max(0, Math.min(pm25, maxPm25));
  return Math.sqrt(clamped / maxPm25);
}

/** Continuous 0..1 intensity for PM10 (µg/m³) spike height. */
export function pm10SpikeIntensity(pm10: number, maxPm10 = 360): number {
  const clamped = Math.max(0, Math.min(pm10, maxPm10));
  return Math.sqrt(clamped / maxPm10);
}

/** Smooth vitality score (0..1) from AQI for the 3D LivingEarth shader. */
export function vitalityFromAqi(aqi: number): number {
  if (!Number.isFinite(aqi) || aqi <= 15) return 0.96;
  const normalized = Math.max(0, Math.min(1, 1 - Math.pow(aqi / 280, 0.72)));
  return Number(normalized.toFixed(3));
}

/** Smooth smog aerosol haze uniform (0..1) from PM2.5 (µg/m³). */
export function smogFromPm25(pm25: number): number {
  if (!Number.isFinite(pm25) || pm25 <= 5) return 0.02;
  const s = Math.max(0, Math.min(1, Math.pow(pm25 / 160, 0.68)));
  return Number(s.toFixed(3));
}

/** Multiple of WHO 2021 24-hour PM2.5 guideline (15 µg/m³). */
export function whoPm25Multiple(pm25: number): number {
  return Number((Math.max(0, pm25) / WHO_24H_GUIDELINES.pm25).toFixed(1));
}
