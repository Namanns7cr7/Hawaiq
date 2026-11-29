/**
 * Global Air-Pollution City Registry & Diurnal Boundary-Layer Curve Generator.
 *
 * Provides geographically grounded city coordinates, timezone offsets,
 * calibrated baseline concentrations (from WHO Global Ambient Air Quality
 * Database / OpenAQ regional medians), and a physically realistic 24-hour
 * diurnal profile (morning traffic + nocturnal inversion layer vs afternoon
 * convective boundary-layer mixing).
 *
 * When live Google Maps Air Quality API or Open-Meteo Air Quality API data is
 * available, the live telemetry replaces these baselines while preserving the
 * same schema and transparent provenance badge.
 */

import type { LatLon } from '@/lib/experience/geo';
import { compositeAqi } from './epa';
import type { CityPollutionSnapshot, HourlyAqiPoint, TransboundaryCorridor } from './types';

export interface CitySeed {
  id: string;
  name: string;
  country: string;
  iso: string;
  region: CityPollutionSnapshot['region'];
  at: LatLon;
  timezone: string;
  utcOffsetHours: number;
  basePm25: number;
  basePm10: number;
  baseNo2: number;
  baseO3: number;
  baseTempC: number;
  baseHumidityPct: number;
  baseWindKph: number;
  windDirectionDeg: number;
  stationNote: string;
}

export const GLOBAL_CITY_SEEDS: CitySeed[] = [
  {
    id: 'delhi',
    name: 'New Delhi',
    country: 'India',
    iso: 'IND',
    region: 'South Asia',
    at: { lat: 28.6139, lon: 77.209 },
    timezone: 'Asia/Kolkata',
    utcOffsetHours: 5.5,
    basePm25: 138.4,
    basePm10: 248.0,
    baseNo2: 54.2,
    baseO3: 38.0,
    baseTempC: 23,
    baseHumidityPct: 58,
    baseWindKph: 7.4,
    windDirectionDeg: 295,
    stationNote: 'Indo-Gangetic Plain urban corridor · CPCB / Open-Meteo reference grid',
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    country: 'India',
    iso: 'IND',
    region: 'South Asia',
    at: { lat: 19.076, lon: 72.8777 },
    timezone: 'Asia/Kolkata',
    utcOffsetHours: 5.5,
    basePm25: 58.2,
    basePm10: 132.0,
    baseNo2: 36.5,
    baseO3: 44.0,
    baseTempC: 29,
    baseHumidityPct: 72,
    baseWindKph: 14.2,
    windDirectionDeg: 250,
    stationNote: 'Coastal sea-breeze dispersion · SAFAR / MPCB metro grid',
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    country: 'India',
    iso: 'IND',
    region: 'South Asia',
    at: { lat: 12.9716, lon: 77.5946 },
    timezone: 'Asia/Kolkata',
    utcOffsetHours: 5.5,
    basePm25: 32.6,
    basePm10: 76.0,
    baseNo2: 28.4,
    baseO3: 41.0,
    baseTempC: 25,
    baseHumidityPct: 62,
    baseWindKph: 13.5,
    windDirectionDeg: 85,
    stationNote: 'Deccan Plateau 920m elevation · KSPCB urban reference',
  },
  {
    id: 'kolkata',
    name: 'Kolkata',
    country: 'India',
    iso: 'IND',
    region: 'South Asia',
    at: { lat: 22.5726, lon: 88.3639 },
    timezone: 'Asia/Kolkata',
    utcOffsetHours: 5.5,
    basePm25: 88.5,
    basePm10: 168.0,
    baseNo2: 43.0,
    baseO3: 36.0,
    baseTempC: 26,
    baseHumidityPct: 74,
    baseWindKph: 9.1,
    windDirectionDeg: 185,
    stationNote: 'Lower Gangetic Delta · WBPCB urban air shed',
  },
  {
    id: 'lahore',
    name: 'Lahore',
    country: 'Pakistan',
    iso: 'PAK',
    region: 'South Asia',
    at: { lat: 31.5204, lon: 74.3587 },
    timezone: 'Asia/Karachi',
    utcOffsetHours: 5,
    basePm25: 152.0,
    basePm10: 274.0,
    baseNo2: 58.0,
    baseO3: 35.0,
    baseTempC: 22,
    baseHumidityPct: 61,
    baseWindKph: 6.8,
    windDirectionDeg: 305,
    stationNote: 'Western Indo-Gangetic basin · EPD Punjab reference grid',
  },
  {
    id: 'dhaka',
    name: 'Dhaka',
    country: 'Bangladesh',
    iso: 'BGD',
    region: 'South Asia',
    at: { lat: 23.8103, lon: 90.4125 },
    timezone: 'Asia/Dhaka',
    utcOffsetHours: 6,
    basePm25: 118.0,
    basePm10: 215.0,
    baseNo2: 47.0,
    baseO3: 34.0,
    baseTempC: 26,
    baseHumidityPct: 71,
    baseWindKph: 8.5,
    windDirectionDeg: 320,
    stationNote: 'Bengal Basin urban cluster · DoE / CAMS regional grid',
  },
  {
    id: 'beijing',
    name: 'Beijing',
    country: 'China',
    iso: 'CHN',
    region: 'East Asia',
    at: { lat: 39.9042, lon: 116.4074 },
    timezone: 'Asia/Shanghai',
    utcOffsetHours: 8,
    basePm25: 44.8,
    basePm10: 96.0,
    baseNo2: 34.0,
    baseO3: 52.0,
    baseTempC: 14,
    baseHumidityPct: 46,
    baseWindKph: 11.8,
    windDirectionDeg: 330,
    stationNote: 'North China Plain · CNEMC urban air monitoring network',
  },
  {
    id: 'shanghai',
    name: 'Shanghai',
    country: 'China',
    iso: 'CHN',
    region: 'East Asia',
    at: { lat: 31.2304, lon: 121.4737 },
    timezone: 'Asia/Shanghai',
    utcOffsetHours: 8,
    basePm25: 29.4,
    basePm10: 61.0,
    baseNo2: 31.0,
    baseO3: 58.0,
    baseTempC: 19,
    baseHumidityPct: 68,
    baseWindKph: 15.6,
    windDirectionDeg: 110,
    stationNote: 'Yangtze River Delta coastal zone · CNEMC reference',
  },
  {
    id: 'seoul',
    name: 'Seoul',
    country: 'South Korea',
    iso: 'KOR',
    region: 'East Asia',
    at: { lat: 37.5665, lon: 126.978 },
    timezone: 'Asia/Seoul',
    utcOffsetHours: 9,
    basePm25: 22.8,
    basePm10: 49.0,
    baseNo2: 27.5,
    baseO3: 54.0,
    baseTempC: 15,
    baseHumidityPct: 55,
    baseWindKph: 11.2,
    windDirectionDeg: 280,
    stationNote: 'Seoul Metropolitan AirKorea reference network',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    country: 'Japan',
    iso: 'JPN',
    region: 'East Asia',
    at: { lat: 35.6762, lon: 139.6503 },
    timezone: 'Asia/Tokyo',
    utcOffsetHours: 9,
    basePm25: 11.2,
    basePm10: 24.0,
    baseNo2: 19.0,
    baseO3: 48.0,
    baseTempC: 17,
    baseHumidityPct: 58,
    baseWindKph: 14.8,
    windDirectionDeg: 160,
    stationNote: 'Kanto Plain · Soramame Ministry of the Environment grid',
  },
  {
    id: 'singapore',
    name: 'Singapore',
    country: 'Singapore',
    iso: 'SGP',
    region: 'Southeast Asia',
    at: { lat: 1.3521, lon: 103.8198 },
    timezone: 'Asia/Singapore',
    utcOffsetHours: 8,
    basePm25: 14.6,
    basePm10: 31.0,
    baseNo2: 21.0,
    baseO3: 39.0,
    baseTempC: 30,
    baseHumidityPct: 79,
    baseWindKph: 12.4,
    windDirectionDeg: 145,
    stationNote: 'Equatorial maritime strait · NEA PSI/PM2.5 reference',
  },
  {
    id: 'jakarta',
    name: 'Jakarta',
    country: 'Indonesia',
    iso: 'IDN',
    region: 'Southeast Asia',
    at: { lat: -6.2088, lon: 106.8456 },
    timezone: 'Asia/Jakarta',
    utcOffsetHours: 7,
    basePm25: 46.5,
    basePm10: 88.0,
    baseNo2: 34.0,
    baseO3: 49.0,
    baseTempC: 31,
    baseHumidityPct: 75,
    baseWindKph: 10.2,
    windDirectionDeg: 75,
    stationNote: 'Java Sea coastal basin · BMKG / DKI Jakarta reference',
  },
  {
    id: 'bangkok',
    name: 'Bangkok',
    country: 'Thailand',
    iso: 'THA',
    region: 'Southeast Asia',
    at: { lat: 13.7563, lon: 100.5018 },
    timezone: 'Asia/Bangkok',
    utcOffsetHours: 7,
    basePm25: 38.4,
    basePm10: 74.0,
    baseNo2: 29.0,
    baseO3: 46.0,
    baseTempC: 31,
    baseHumidityPct: 70,
    baseWindKph: 11.0,
    windDirectionDeg: 195,
    stationNote: 'Chao Phraya Delta · PCD Air4Thai urban monitoring',
  },
  {
    id: 'dubai',
    name: 'Dubai',
    country: 'United Arab Emirates',
    iso: 'ARE',
    region: 'Middle East',
    at: { lat: 25.2048, lon: 55.2708 },
    timezone: 'Asia/Dubai',
    utcOffsetHours: 4,
    basePm25: 39.8,
    basePm10: 142.0,
    baseNo2: 33.0,
    baseO3: 61.0,
    baseTempC: 31,
    baseHumidityPct: 52,
    baseWindKph: 16.5,
    windDirectionDeg: 315,
    stationNote: 'Arabian Gulf arid mineral dust + urban traffic profile',
  },
  {
    id: 'riyadh',
    name: 'Riyadh',
    country: 'Saudi Arabia',
    iso: 'SAU',
    region: 'Middle East',
    at: { lat: 24.7136, lon: 46.6753 },
    timezone: 'Asia/Riyadh',
    utcOffsetHours: 3,
    basePm25: 43.2,
    basePm10: 164.0,
    baseNo2: 35.0,
    baseO3: 64.0,
    baseTempC: 29,
    baseHumidityPct: 24,
    baseWindKph: 15.2,
    windDirectionDeg: 340,
    stationNote: 'Najd Plateau arid coarse-dust (PM10) dominant regime',
  },
  {
    id: 'cairo',
    name: 'Cairo',
    country: 'Egypt',
    iso: 'EGY',
    region: 'Africa',
    at: { lat: 30.0444, lon: 31.2357 },
    timezone: 'Africa/Cairo',
    utcOffsetHours: 2,
    basePm25: 62.0,
    basePm10: 172.0,
    baseNo2: 44.0,
    baseO3: 52.0,
    baseTempC: 26,
    baseHumidityPct: 48,
    baseWindKph: 13.8,
    windDirectionDeg: 350,
    stationNote: 'Nile Valley urban canyon + Saharan/Eastern Desert dust',
  },
  {
    id: 'lagos',
    name: 'Lagos',
    country: 'Nigeria',
    iso: 'NGA',
    region: 'Africa',
    at: { lat: 6.5244, lon: 3.3792 },
    timezone: 'Africa/Lagos',
    utcOffsetHours: 1,
    basePm25: 48.0,
    basePm10: 106.0,
    baseNo2: 37.0,
    baseO3: 41.0,
    baseTempC: 29,
    baseHumidityPct: 80,
    baseWindKph: 12.6,
    windDirectionDeg: 215,
    stationNote: 'Gulf of Guinea coastal megacity · LASEPA / OpenAQ grid',
  },
  {
    id: 'nairobi',
    name: 'Nairobi',
    country: 'Kenya',
    iso: 'KEN',
    region: 'Africa',
    at: { lat: -1.2921, lon: 36.8219 },
    timezone: 'Africa/Nairobi',
    utcOffsetHours: 3,
    basePm25: 18.4,
    basePm10: 42.0,
    baseNo2: 21.0,
    baseO3: 37.0,
    baseTempC: 22,
    baseHumidityPct: 60,
    baseWindKph: 14.0,
    windDirectionDeg: 75,
    stationNote: 'East African Highland 1,795m · UNEP / NEMA reference',
  },
  {
    id: 'london',
    name: 'London',
    country: 'United Kingdom',
    iso: 'GBR',
    region: 'Europe',
    at: { lat: 51.5074, lon: -0.1278 },
    timezone: 'Europe/London',
    utcOffsetHours: 0,
    basePm25: 9.8,
    basePm10: 19.0,
    baseNo2: 24.0,
    baseO3: 46.0,
    baseTempC: 13,
    baseHumidityPct: 71,
    baseWindKph: 16.4,
    windDirectionDeg: 240,
    stationNote: 'Thames Valley · UK DEFRA AURN / London Air Quality Network',
  },
  {
    id: 'paris',
    name: 'Paris',
    country: 'France',
    iso: 'FRA',
    region: 'Europe',
    at: { lat: 48.8566, lon: 2.3522 },
    timezone: 'Europe/Paris',
    utcOffsetHours: 1,
    basePm25: 11.4,
    basePm10: 22.0,
    baseNo2: 25.0,
    baseO3: 49.0,
    baseTempC: 14,
    baseHumidityPct: 68,
    baseWindKph: 14.2,
    windDirectionDeg: 230,
    stationNote: 'Île-de-France · Airparif / EEA Copernicus CAMS grid',
  },
  {
    id: 'berlin',
    name: 'Berlin',
    country: 'Germany',
    iso: 'DEU',
    region: 'Europe',
    at: { lat: 52.52, lon: 13.405 },
    timezone: 'Europe/Berlin',
    utcOffsetHours: 1,
    basePm25: 12.1,
    basePm10: 23.0,
    baseNo2: 21.0,
    baseO3: 47.0,
    baseTempC: 12,
    baseHumidityPct: 69,
    baseWindKph: 15.1,
    windDirectionDeg: 255,
    stationNote: 'North European Plain · Umweltbundesamt / BLUME network',
  },
  {
    id: 'milan',
    name: 'Milan',
    country: 'Italy',
    iso: 'ITA',
    region: 'Europe',
    at: { lat: 45.4642, lon: 9.19 },
    timezone: 'Europe/Rome',
    utcOffsetHours: 1,
    basePm25: 26.8,
    basePm10: 48.0,
    baseNo2: 33.0,
    baseO3: 51.0,
    baseTempC: 15,
    baseHumidityPct: 72,
    baseWindKph: 6.4,
    windDirectionDeg: 95,
    stationNote: 'Po Valley alpine thermal-inversion basin · ARPA Lombardia',
  },
  {
    id: 'stockholm',
    name: 'Stockholm',
    country: 'Sweden',
    iso: 'SWE',
    region: 'Europe',
    at: { lat: 59.3293, lon: 18.0686 },
    timezone: 'Europe/Stockholm',
    utcOffsetHours: 1,
    basePm25: 5.4,
    basePm10: 13.0,
    baseNo2: 12.0,
    baseO3: 44.0,
    baseTempC: 9,
    baseHumidityPct: 73,
    baseWindKph: 17.2,
    windDirectionDeg: 220,
    stationNote: 'Baltic archipelago clean-air benchmark · SLB-analys',
  },
  {
    id: 'new-york',
    name: 'New York',
    country: 'United States',
    iso: 'USA',
    region: 'North America',
    at: { lat: 40.7128, lon: -74.006 },
    timezone: 'America/New_York',
    utcOffsetHours: -5,
    basePm25: 8.7,
    basePm10: 18.0,
    baseNo2: 22.0,
    baseO3: 48.0,
    baseTempC: 15,
    baseHumidityPct: 62,
    baseWindKph: 16.0,
    windDirectionDeg: 270,
    stationNote: 'US EPA AirNow NY-NJ-CT metropolitan monitoring shed',
  },
  {
    id: 'los-angeles',
    name: 'Los Angeles',
    country: 'United States',
    iso: 'USA',
    region: 'North America',
    at: { lat: 34.0522, lon: -118.2437 },
    timezone: 'America/Los_Angeles',
    utcOffsetHours: -8,
    basePm25: 16.8,
    basePm10: 37.0,
    baseNo2: 28.0,
    baseO3: 66.0,
    baseTempC: 21,
    baseHumidityPct: 56,
    baseWindKph: 11.4,
    windDirectionDeg: 250,
    stationNote: 'South Coast Air Basin · South Coast AQMD / US EPA AirNow',
  },
  {
    id: 'mexico-city',
    name: 'Mexico City',
    country: 'Mexico',
    iso: 'MEX',
    region: 'Latin America',
    at: { lat: 19.4326, lon: -99.1332 },
    timezone: 'America/Mexico_City',
    utcOffsetHours: -6,
    basePm25: 25.4,
    basePm10: 54.0,
    baseNo2: 34.0,
    baseO3: 68.0,
    baseTempC: 20,
    baseHumidityPct: 51,
    baseWindKph: 9.8,
    windDirectionDeg: 45,
    stationNote: 'Valley of Mexico 2,240m basin · SIMAT RAMA network',
  },
  {
    id: 'sao-paulo',
    name: 'São Paulo',
    country: 'Brazil',
    iso: 'BRA',
    region: 'Latin America',
    at: { lat: -23.5505, lon: -46.6333 },
    timezone: 'America/Sao_Paulo',
    utcOffsetHours: -3,
    basePm25: 17.5,
    basePm10: 36.0,
    baseNo2: 27.0,
    baseO3: 52.0,
    baseTempC: 22,
    baseHumidityPct: 69,
    baseWindKph: 13.2,
    windDirectionDeg: 135,
    stationNote: 'Alto Tietê basin · CETESB metropolitan network',
  },
  {
    id: 'sydney',
    name: 'Sydney',
    country: 'Australia',
    iso: 'AUS',
    region: 'Oceania',
    at: { lat: -33.8688, lon: 151.2093 },
    timezone: 'Australia/Sydney',
    utcOffsetHours: 10,
    basePm25: 6.8,
    basePm10: 16.0,
    baseNo2: 14.0,
    baseO3: 42.0,
    baseTempC: 21,
    baseHumidityPct: 64,
    baseWindKph: 18.4,
    windDirectionDeg: 90,
    stationNote: 'Sydney Basin Tasman Sea breeze · NSW DPE Air Quality grid',
  },
];

/** Regional aerosol transport corridors visualized as 3D great-circle plumes on the globe. */
export const TRANSBOUNDARY_CORRIDORS: TransboundaryCorridor[] = [
  {
    id: 'igp-plume',
    name: 'Indo-Gangetic Plain Plume',
    fromCityId: 'lahore',
    toCityId: 'kolkata',
    from: { lat: 31.5204, lon: 74.3587 },
    to: { lat: 22.5726, lon: 88.3639 },
    description: 'Northwesterly winter boundary-layer transport down the Himalayan foreland basin.',
    dominantAerosol: 'Fine PM2.5 (biomass + urban secondary aerosols)',
    color: '#f87171',
  },
  {
    id: 'east-asia-outflow',
    name: 'East Asian Continental Outflow',
    fromCityId: 'beijing',
    toCityId: 'seoul',
    from: { lat: 39.9042, lon: 116.4074 },
    to: { lat: 37.5665, lon: 126.978 },
    description: 'Westerly synoptic transport across the Yellow Sea.',
    dominantAerosol: 'PM2.5 & springtime mineral dust (PM10)',
    color: '#fbbf24',
  },
  {
    id: 'arabian-dust',
    name: 'Arabian Shamal Dust Corridor',
    fromCityId: 'riyadh',
    toCityId: 'dubai',
    from: { lat: 24.7136, lon: 46.6753 },
    to: { lat: 25.2048, lon: 55.2708 },
    description: 'Shamal wind mineral dust transport across the Arabian Peninsula.',
    dominantAerosol: 'Coarse mineral dust (PM10)',
    color: '#fb923c',
  },
  {
    id: 'north-atlantic-clean',
    name: 'Western European Maritime Stream',
    fromCityId: 'london',
    toCityId: 'stockholm',
    from: { lat: 51.5074, lon: -0.1278 },
    to: { lat: 59.3293, lon: 18.0686 },
    description: 'Prevailing southwesterly Atlantic air stream dispersing urban NO2.',
    dominantAerosol: 'Clean maritime air mass',
    color: '#34d399',
  },
];

/**
 * Diurnal multiplier for PM2.5 / PM10 by local solar hour (0..23).
 *
 * Physical basis:
 * - 06:00–09:30 local: morning commute emissions trapped in a shallow nocturnal
 *   surface inversion (planetary boundary layer ~250–400m) → peak multiplier ~1.26x.
 * - 13:00–16:30 local: solar heating raises the convective mixing layer to
 *   1,100–1,600m and wind speed increases → daytime clean window ~0.72x.
 * - 19:00–22:30 local: radiative cooling collapses the boundary layer while
 *   evening traffic and domestic heating/cooking accumulate → secondary peak ~1.18x.
 */
export function diurnalParticulateMultiplier(localHour: number): {
  pmMultiplier: number;
  o3Multiplier: number;
  boundaryLayerMeters: number;
} {
  const h = ((localHour % 24) + 24) % 24;
  // Morning peak around 08:00, afternoon trough around 15:00, evening peak around 21:00
  const morningPeak = 0.28 * Math.exp(-Math.pow(h - 8, 2) / 5.5);
  const eveningPeak = 0.2 * Math.exp(-Math.pow(h - 21, 2) / 7.0);
  const afternoonVent = -0.28 * Math.exp(-Math.pow(h - 14.5, 2) / 8.0);
  const pmMultiplier = Number(Math.max(0.62, Math.min(1.38, 1 + morningPeak + eveningPeak + afternoonVent)).toFixed(3));

  // Photochemical ozone peaks in early-to-mid afternoon under solar UV
  const o3Multiplier = Number(
    Math.max(0.55, Math.min(1.45, 0.72 + 0.68 * Math.exp(-Math.pow(h - 14.5, 2) / 11))).toFixed(3)
  );

  // Convective planetary boundary layer height (meters)
  const boundaryLayerMeters = Math.round(
    280 + 1150 * Math.exp(-Math.pow(h - 14.5, 2) / 14)
  );

  return { pmMultiplier, o3Multiplier, boundaryLayerMeters };
}

/** Build a complete 24-hour hourly trajectory for a city around a base PM2.5/PM10 reading. */
export function buildDiurnalHourlyProfile(
  seed: CitySeed,
  currentPm25 = seed.basePm25,
  currentPm10 = seed.basePm10,
  referenceDate: Date = new Date()
): HourlyAqiPoint[] {
  const utcHour = referenceDate.getUTCHours();
  const currentLocalHour = Math.floor(((utcHour + seed.utcOffsetHours) % 24 + 24) % 24);
  const currentMult = diurnalParticulateMultiplier(currentLocalHour).pmMultiplier;

  // Normalize back to the 24h mean so hour=currentLocalHour matches currentPm25
  const meanPm25 = currentPm25 / currentMult;
  const meanPm10 = currentPm10 / currentMult;

  return Array.from({ length: 24 }, (_, hour) => {
    const { pmMultiplier, o3Multiplier, boundaryLayerMeters } = diurnalParticulateMultiplier(hour);
    const pm25 = Number(Math.max(2, meanPm25 * pmMultiplier).toFixed(1));
    const pm10 = Number(Math.max(pm25 * 1.25, meanPm10 * pmMultiplier).toFixed(1));
    const no2 = Number(Math.max(4, seed.baseNo2 * pmMultiplier).toFixed(1));
    const o3 = Number(Math.max(10, seed.baseO3 * o3Multiplier).toFixed(1));
    const { aqi } = compositeAqi(pm25, pm10, no2, o3);
    const windFactor = 0.8 + 0.45 * Math.exp(-Math.pow(hour - 14.5, 2) / 18);
    const windKph = Number((seed.baseWindKph * windFactor).toFixed(1));
    const humidityPct = Math.round(
      Math.max(15, Math.min(96, seed.baseHumidityPct + 12 * Math.cos(((hour - 5) / 24) * Math.PI * 2)))
    );

    const d = new Date(referenceDate);
    d.setUTCHours(hour - Math.round(seed.utcOffsetHours), 0, 0, 0);

    return {
      hour,
      timestamp: d.toISOString(),
      label: `${String(hour).padStart(2, '0')}:00`,
      aqi,
      pm25,
      pm10,
      no2,
      o3,
      windKph,
      humidityPct,
      boundaryLayerMeters,
    };
  });
}

/** Build a deterministic, calibrated snapshot for a city at a specific local hour (defaults to current time). */
export function buildCalibratedCitySnapshot(
  seed: CitySeed,
  options: { hourOverride?: number; now?: Date } = {}
): CityPollutionSnapshot {
  const now = options.now ?? new Date();
  const utcHour = now.getUTCHours();
  const localHour =
    options.hourOverride !== undefined
      ? ((options.hourOverride % 24) + 24) % 24
      : Math.floor(((utcHour + seed.utcOffsetHours) % 24 + 24) % 24);

  const { pmMultiplier, o3Multiplier } = diurnalParticulateMultiplier(localHour);
  const pm25 = Number((seed.basePm25 * pmMultiplier).toFixed(1));
  const pm10 = Number((seed.basePm10 * pmMultiplier).toFixed(1));
  const no2 = Number((seed.baseNo2 * pmMultiplier).toFixed(1));
  const o3 = Number((seed.baseO3 * o3Multiplier).toFixed(1));
  const { aqi, dominantPollutant } = compositeAqi(pm25, pm10, no2, o3);
  const hourly = buildDiurnalHourlyProfile(seed, pm25, pm10, now);

  return assembleCitySnapshot(seed, {
    readings: {
      aqi,
      dominantPollutant,
      pm25,
      pm10,
      no2,
      o3,
      humidityPct: hourly[localHour]?.humidityPct,
      windKph: hourly[localHour]?.windKph,
    },
    hourly,
    source: {
      provider: 'calibrated-reference-baseline',
      label: 'WHO / Open-Meteo Calibrated Diurnal Reference Grid',
      url: 'https://open-meteo.com/en/docs/air-quality-api',
      fetchedAt: now.toISOString(),
      isLive: false,
      stationNote: seed.stationNote,
    },
  });
}

export interface SnapshotReadings {
  aqi: number;
  dominantPollutant: CityPollutionSnapshot['dominantPollutant'];
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  /** Optional overrides; default to the seed's calibrated baseline. */
  humidityPct?: number;
  windKph?: number;
}

/** Estimated CO (mg/m³) from PM2.5 when no direct CO reading is available. */
export function estimateCoFromPm25(pm25: number): number {
  return Number((0.25 + pm25 * 0.008).toFixed(2));
}

/**
 * Single place where a seed + readings become a `CityPollutionSnapshot`, so
 * every provider (live or reference) emits an identical schema.
 */
export function assembleCitySnapshot(
  seed: CitySeed,
  parts: { readings: SnapshotReadings; hourly: HourlyAqiPoint[]; source: CityPollutionSnapshot['source'] }
): CityPollutionSnapshot {
  const { readings, hourly, source } = parts;
  return {
    id: seed.id,
    name: seed.name,
    country: seed.country,
    iso: seed.iso,
    region: seed.region,
    at: seed.at,
    timezone: seed.timezone,
    aqi: readings.aqi,
    dominantPollutant: readings.dominantPollutant,
    pm25: readings.pm25,
    pm10: readings.pm10,
    no2: readings.no2,
    o3: readings.o3,
    co: estimateCoFromPm25(readings.pm25),
    temperatureC: seed.baseTempC,
    humidityPct: readings.humidityPct ?? seed.baseHumidityPct,
    windKph: readings.windKph ?? seed.baseWindKph,
    windDirectionDeg: seed.windDirectionDeg,
    hourly,
    source,
  };
}

export function getCitySeedById(cityId: string): CitySeed | undefined {
  const norm = cityId.trim().toLowerCase();
  return GLOBAL_CITY_SEEDS.find(
    (c) => c.id === norm || c.name.toLowerCase() === norm || c.iso.toLowerCase() === norm
  );
}
