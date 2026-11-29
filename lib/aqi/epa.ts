/**
 * Deterministic US EPA Air Quality Index (AQI) equations & breakpoint tables.
 *
 * Uses the 2024 revised US EPA PM2.5 breakpoints (effective May 6, 2024:
 * annual standard lowered to 9.0 µg/m³ for AQI 50) and standard US EPA PM10
 * 24-hour breakpoints.
 *
 * Pure functions, zero external dependencies, 100% unit-tested.
 */

import type { AqiBandMeta, AqiCategoryId, HourlyAqiPoint } from './types';

export type AqiScale = 'US-EPA-2024' | 'INDIA-CPCB-NAQI';

export type CpcbCategoryId =
  | 'good'
  | 'satisfactory'
  | 'moderate'
  | 'poor'
  | 'very-poor'
  | 'severe';

export interface CpcbBandMeta {
  id: CpcbCategoryId;
  label: string;
  range: [number, number];
  healthImpact: string;
}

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

/** India CPCB National AQI (NAQI) 24-hour PM2.5 breakpoints (µg/m³) */
const CPCB_PM25_BREAKPOINTS: BreakpointRow[] = [
  { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
  { cLow: 31, cHigh: 60, iLow: 51, iHigh: 100 },
  { cLow: 61, cHigh: 90, iLow: 101, iHigh: 200 },
  { cLow: 91, cHigh: 120, iLow: 201, iHigh: 300 },
  { cLow: 121, cHigh: 250, iLow: 301, iHigh: 400 },
  { cLow: 251, cHigh: 500, iLow: 401, iHigh: 500 },
];

/** India CPCB National AQI (NAQI) 24-hour PM10 breakpoints (µg/m³) */
const CPCB_PM10_BREAKPOINTS: BreakpointRow[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 51, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 101, cHigh: 250, iLow: 101, iHigh: 200 },
  { cLow: 251, cHigh: 350, iLow: 201, iHigh: 300 },
  { cLow: 351, cHigh: 430, iLow: 301, iHigh: 400 },
  { cLow: 431, cHigh: 600, iLow: 401, iHigh: 500 },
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

/** Calculate Indian CPCB NAQI sub-index from 24h PM2.5 concentration (µg/m³). */
export function pm25ToCpcbAqi(pm25UgM3: number): number {
  if (!Number.isFinite(pm25UgM3) || pm25UgM3 <= 0) return 0;
  // CPCB continuous category intervals at integer boundaries (0..30, 30..60, 60..90, 90..120, 120..250, >250)
  for (let i = 0; i < CPCB_PM25_BREAKPOINTS.length; i++) {
    const row = CPCB_PM25_BREAKPOINTS[i];
    const lower = i === 0 ? 0 : CPCB_PM25_BREAKPOINTS[i - 1].cHigh;
    if (pm25UgM3 <= row.cHigh) {
      const span = Math.max(1, row.cHigh - lower);
      const aqi = ((row.iHigh - row.iLow) / span) * (pm25UgM3 - lower) + row.iLow;
      return Math.round(aqi);
    }
  }
  return 500;
}

/** Calculate Indian CPCB NAQI sub-index from 24h PM10 concentration (µg/m³). */
export function pm10ToCpcbAqi(pm10UgM3: number): number {
  if (!Number.isFinite(pm10UgM3) || pm10UgM3 <= 0) return 0;
  for (let i = 0; i < CPCB_PM10_BREAKPOINTS.length; i++) {
    const row = CPCB_PM10_BREAKPOINTS[i];
    const lower = i === 0 ? 0 : CPCB_PM10_BREAKPOINTS[i - 1].cHigh;
    if (pm10UgM3 <= row.cHigh) {
      const span = Math.max(1, row.cHigh - lower);
      const aqi = ((row.iHigh - row.iLow) / span) * (pm10UgM3 - lower) + row.iLow;
      return Math.round(aqi);
    }
  }
  return 500;
}

export const CPCB_AQI_BANDS: Record<CpcbCategoryId, CpcbBandMeta> = {
  good: {
    id: 'good',
    label: 'Good',
    range: [0, 50],
    healthImpact: 'Minimal impact.',
  },
  satisfactory: {
    id: 'satisfactory',
    label: 'Satisfactory',
    range: [51, 100],
    healthImpact: 'Minor breathing discomfort to sensitive people.',
  },
  moderate: {
    id: 'moderate',
    label: 'Moderately Polluted',
    range: [101, 200],
    healthImpact: 'Breathing discomfort to people with lungs, asthma, and heart diseases.',
  },
  poor: {
    id: 'poor',
    label: 'Poor',
    range: [201, 300],
    healthImpact: 'Breathing discomfort to most people on prolonged exposure.',
  },
  'very-poor': {
    id: 'very-poor',
    label: 'Very Poor',
    range: [301, 400],
    healthImpact: 'Respiratory illness on prolonged exposure.',
  },
  severe: {
    id: 'severe',
    label: 'Severe',
    range: [401, 500],
    healthImpact: 'Affects healthy people and seriously impacts those with existing diseases.',
  },
};

/** Resolve Indian CPCB NAQI value (0..500) to its official category metadata. */
export function getCpcbAqiBand(cpcbAqi: number): CpcbBandMeta {
  const v = Math.max(0, Math.round(cpcbAqi));
  if (v <= 50) return CPCB_AQI_BANDS.good;
  if (v <= 100) return CPCB_AQI_BANDS.satisfactory;
  if (v <= 200) return CPCB_AQI_BANDS.moderate;
  if (v <= 300) return CPCB_AQI_BANDS.poor;
  if (v <= 400) return CPCB_AQI_BANDS['very-poor'];
  return CPCB_AQI_BANDS.severe;
}

/** Multiple of WHO 2021 24-hour PM2.5 guideline (15 µg/m³). */
export function whoPm25Multiple(pm25: number): number {
  return Number((Math.max(0, pm25) / WHO_24H_GUIDELINES.pm25).toFixed(1));
}

export function whoPm10Multiple(pm10: number): number {
  return Number((Math.max(0, pm10) / WHO_24H_GUIDELINES.pm10).toFixed(1));
}

export interface DaylightWindowSummary {
  startHour: number;
  endHour: number;
  startLabel: string;
  endLabel: string;
  label: string;
  meanAqi: number;
  meanPm25: number;
  boundaryLayerMeters: number;
}

export interface PeakHazardSummary {
  startHour: number;
  endHour: number;
  startLabel: string;
  endLabel: string;
  peakAqi: number;
  peakPm25: number;
  peakLabel: string;
}

/** Find the cleanest consecutive daylight window (default 2 hours between 06:00 and 18:00). */
export function findSafestDaylightWindow(
  hourly: HourlyAqiPoint[],
  durationHours = 2
): DaylightWindowSummary {
  const span = Math.max(1, Math.min(4, Math.round(durationHours)));
  let bestStart = 14;
  let bestScore = Infinity;

  for (let h = 6; h <= 18 - (span - 1); h++) {
    let sumPm = 0;
    let valid = true;
    for (let offset = 0; offset < span; offset++) {
      const pt = hourly[h + offset];
      if (!pt) {
        valid = false;
        break;
      }
      sumPm += pt.pm25;
    }
    if (!valid) continue;
    const mean = sumPm / span;
    if (mean < bestScore) {
      bestScore = mean;
      bestStart = h;
    }
  }

  const pts = Array.from({ length: span }, (_, idx) => hourly[bestStart + idx]).filter(
    (p): p is HourlyAqiPoint => Boolean(p)
  );
  const safePts = pts.length > 0 ? pts : [hourly[14] ?? hourly[0]].filter(Boolean);
  const count = Math.max(1, safePts.length);
  const meanAqi = Math.round(safePts.reduce((s, p) => s + p.aqi, 0) / count);
  const meanPm25 = Number((safePts.reduce((s, p) => s + p.pm25, 0) / count).toFixed(1));
  const boundaryLayerMeters = Math.round(
    safePts.reduce((s, p) => s + p.boundaryLayerMeters, 0) / count
  );
  const endHour = (bestStart + span) % 24;
  const startLabel = `${String(bestStart).padStart(2, '0')}:00`;
  const endLabel = `${String(endHour).padStart(2, '0')}:00`;

  return {
    startHour: bestStart,
    endHour,
    startLabel,
    endLabel,
    label: `${startLabel}–${endLabel}`,
    meanAqi,
    meanPm25,
    boundaryLayerMeters,
  };
}

/** Find the cleanest single daylight hour (06:00–18:00) for exercise scheduling. */
export function findCleanestDaylightHour(hourly: HourlyAqiPoint[]): number {
  let bestH = 14;
  let minPm = Infinity;
  for (let h = 6; h <= 18; h++) {
    const pt = hourly[h];
    if (pt && pt.pm25 < minPm) {
      minPm = pt.pm25;
      bestH = h;
    }
  }
  return bestH;
}

/** Find the peak 24-hour particulate hazard hour and 2-hour window. */
export function findPeakHazardWindow(hourly: HourlyAqiPoint[]): PeakHazardSummary {
  let worstHour = 8;
  let maxPm25 = -1;
  for (const pt of hourly) {
    if (pt.pm25 > maxPm25) {
      maxPm25 = pt.pm25;
      worstHour = pt.hour;
    }
  }
  const pt = hourly[worstHour] ?? hourly[8] ?? hourly[0];
  const endHour = (worstHour + 2) % 24;
  return {
    startHour: worstHour,
    endHour,
    startLabel: `${String(worstHour).padStart(2, '0')}:00`,
    endLabel: `${String(endHour).padStart(2, '0')}:00`,
    peakAqi: pt ? pt.aqi : 0,
    peakPm25: pt ? pt.pm25 : 0,
    peakLabel: pt ? pt.label : `${String(worstHour).padStart(2, '0')}:00`,
  };
}

/** Plain-English 5-second morning briefing verdict from AQI + cleanest/worst windows. */
export function buildMorningVerdict(params: {
  displayAqi: number;
  bandLabel: string;
  cityName: string;
  safestWindowLabel: string;
  safestWindowPm25: number;
  worstHourLabel: string;
  worstHourPm25: number;
}): { headline: string; action: string } {
  const {
    displayAqi,
    bandLabel,
    cityName,
    safestWindowLabel,
    safestWindowPm25,
    worstHourLabel,
    worstHourPm25,
  } = params;

  if (displayAqi <= 50) {
    return {
      headline: 'The air is clean today. Great conditions for normal outdoor plans.',
      action: `Open windows for fresh air and enjoy outdoor walks freely around ${cityName}.`,
    };
  }
  if (displayAqi <= 100) {
    return {
      headline: 'Air quality is moderate today. Most routines are fine with minor timing care.',
      action: `Prefer ${safestWindowLabel} (${safestWindowPm25} µg/m³) for longer runs or children's outdoor sports.`,
    };
  }
  if (displayAqi <= 150) {
    return {
      headline: 'Sensitive groups should take care today. Here is how to adjust your routine.',
      action: `Move vigorous outdoor exercise to ${safestWindowLabel} (${safestWindowPm25} µg/m³) and keep street-facing windows shut at peak hours.`,
    };
  }
  return {
    headline: `The air is ${bandLabel.toLowerCase()} today. Plan outdoor exposure carefully.`,
    action: `Move workouts indoors, wear a fitted KN95/N95 mask for commutes, and avoid ${worstHourLabel} (${worstHourPm25} µg/m³ peak).`,
  };
}
