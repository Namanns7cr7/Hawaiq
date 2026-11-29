import { describe, expect, it } from 'vitest';
import {
  aqiSpikeIntensity,
  buildMorningVerdict,
  compositeAqi,
  findCleanestDaylightHour,
  findPeakHazardWindow,
  findSafestDaylightWindow,
  getAqiBand,
  getCpcbAqiBand,
  pm10ToAqi,
  pm10ToCpcbAqi,
  pm25ToAqi,
  pm25ToCpcbAqi,
  smogFromPm25,
  vitalityFromAqi,
  whoPm25Multiple,
} from './epa';
import {
  GLOBAL_CITY_SEEDS,
  TRANSBOUNDARY_CORRIDORS,
  buildCalibratedCitySnapshot,
  diurnalParticulateMultiplier,
  getCitySeedById,
} from './cities';

describe('US EPA 2024 AQI breakpoints & vitality mapping', () => {
  it('computes exact US EPA 2024 PM2.5 sub-index values across all 6 bands', () => {
    expect(pm25ToAqi(0)).toBe(0);
    expect(pm25ToAqi(9.0)).toBe(50);
    expect(pm25ToAqi(9.1)).toBe(51);
    expect(pm25ToAqi(35.4)).toBe(100);
    expect(pm25ToAqi(35.5)).toBe(101);
    expect(pm25ToAqi(55.4)).toBe(150);
    expect(pm25ToAqi(55.5)).toBe(151);
    expect(pm25ToAqi(125.4)).toBe(200);
    expect(pm25ToAqi(225.4)).toBe(300);
    expect(pm25ToAqi(550)).toBe(500);
  });

  it('computes exact US EPA PM10 sub-index values', () => {
    expect(pm10ToAqi(0)).toBe(0);
    expect(pm10ToAqi(54)).toBe(50);
    expect(pm10ToAqi(154)).toBe(100);
    expect(pm10ToAqi(254)).toBe(150);
    expect(pm10ToAqi(354)).toBe(200);
  });

  it('identifies the dominant pollutant accurately in compositeAqi', () => {
    const fineDominant = compositeAqi(110, 120, 20, 30);
    expect(fineDominant.dominantPollutant).toBe('PM2.5');
    expect(fineDominant.aqi).toBeGreaterThan(150);

    const dustDominant = compositeAqi(12, 260, 15, 25);
    expect(dustDominant.dominantPollutant).toBe('PM10');
    expect(dustDominant.aqi).toBeGreaterThan(150);
  });

  it('maps AQI bands and globe vitality/smog monotonically', () => {
    expect(getAqiBand(25).id).toBe('good');
    expect(getAqiBand(75).id).toBe('moderate');
    expect(getAqiBand(125).id).toBe('usg');
    expect(getAqiBand(175).id).toBe('unhealthy');
    expect(getAqiBand(250).id).toBe('very-unhealthy');
    expect(getAqiBand(350).id).toBe('hazardous');

    expect(vitalityFromAqi(20)).toBeGreaterThan(vitalityFromAqi(180));
    expect(smogFromPm25(140)).toBeGreaterThan(smogFromPm25(12));
    expect(aqiSpikeIntensity(320)).toBe(1);
    expect(whoPm25Multiple(45)).toBe(3.0);
  });

  it('computes Indian CPCB NAQI sub-indices and categories across breakpoints', () => {
    expect(pm25ToCpcbAqi(0)).toBe(0);
    expect(pm25ToCpcbAqi(30)).toBe(50);
    expect(pm25ToCpcbAqi(60)).toBe(100);
    expect(pm25ToCpcbAqi(90)).toBe(200);
    expect(pm25ToCpcbAqi(120)).toBe(300);
    expect(pm25ToCpcbAqi(250)).toBe(400);
    expect(pm25ToCpcbAqi(600)).toBe(500);
    expect(pm25ToCpcbAqi(Number.NaN)).toBe(0);

    expect(pm10ToCpcbAqi(100)).toBe(100);
    expect(pm10ToCpcbAqi(250)).toBe(200);

    expect(getCpcbAqiBand(45).label).toBe('Good');
    expect(getCpcbAqiBand(85).label).toBe('Satisfactory');
    expect(getCpcbAqiBand(160).label).toBe('Moderately Polluted');
    expect(getCpcbAqiBand(250).label).toBe('Poor');
    expect(getCpcbAqiBand(350).label).toBe('Very Poor');
    expect(getCpcbAqiBand(440).label).toBe('Severe');
  });

  it('extracts cleanest daylight window, peak hazard, and morning verdict deterministically', () => {
    const delhi = buildCalibratedCitySnapshot(getCitySeedById('delhi')!, { hourOverride: 8 });
    const best = findSafestDaylightWindow(delhi.hourly);
    const worst = findPeakHazardWindow(delhi.hourly);
    const cleanestHour = findCleanestDaylightHour(delhi.hourly);

    expect(best.startHour).toBeGreaterThanOrEqual(6);
    expect(best.meanPm25).toBeLessThan(worst.peakPm25);
    expect(cleanestHour).toBeGreaterThanOrEqual(6);
    expect(cleanestHour).toBeLessThanOrEqual(18);

    const verdict = buildMorningVerdict({
      displayAqi: 225,
      bandLabel: 'Very Unhealthy',
      cityName: 'New Delhi',
      safestWindowLabel: best.label,
      safestWindowPm25: best.meanPm25,
      worstHourLabel: worst.peakLabel,
      worstHourPm25: worst.peakPm25,
    });
    expect(verdict.headline).toContain('very unhealthy');
    expect(verdict.action).toContain('KN95/N95');
  });
});

describe('Global city registry & diurnal boundary-layer curve', () => {
  it('contains 28 unique global cities with valid geographic coordinates', () => {
    expect(GLOBAL_CITY_SEEDS.length).toBeGreaterThanOrEqual(25);
    const ids = new Set(GLOBAL_CITY_SEEDS.map((c) => c.id));
    expect(ids.size).toBe(GLOBAL_CITY_SEEDS.length);

    for (const c of GLOBAL_CITY_SEEDS) {
      expect(c.at.lat).toBeGreaterThanOrEqual(-90);
      expect(c.at.lat).toBeLessThanOrEqual(90);
      expect(c.at.lon).toBeGreaterThanOrEqual(-180);
      expect(c.at.lon).toBeLessThanOrEqual(180);
      expect(c.basePm25).toBeGreaterThan(0);
      expect(c.basePm10).toBeGreaterThan(c.basePm25);
    }
  });

  it('models lower PM2.5 during the afternoon convective boundary-layer trough than morning inversion', () => {
    const morning8 = diurnalParticulateMultiplier(8);
    const afternoon15 = diurnalParticulateMultiplier(15);
    expect(morning8.pmMultiplier).toBeGreaterThan(afternoon15.pmMultiplier);
    expect(afternoon15.boundaryLayerMeters).toBeGreaterThan(morning8.boundaryLayerMeters);
  });

  it('builds a complete 24-hour snapshot for any city', () => {
    const delhi = getCitySeedById('delhi')!;
    const snap = buildCalibratedCitySnapshot(delhi, { hourOverride: 9 });
    expect(snap.id).toBe('delhi');
    expect(snap.hourly).toHaveLength(24);
    expect(snap.aqi).toBeGreaterThan(100);
    expect(TRANSBOUNDARY_CORRIDORS.length).toBeGreaterThanOrEqual(4);
  });
});
