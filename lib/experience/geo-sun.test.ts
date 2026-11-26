import { describe, expect, it } from 'vitest';
import { angularDistance, latLonToVec3, slerpLatLon, vec3ToLatLon } from './geo';
import { earthQuality } from './quality';
import { railTravel } from './rail';
import { equationOfTime, solarDeclination, subsolarPoint } from './sun';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('Carbonexo Reused Geospatial, Solar & Quality Primitives', () => {
  it('round-trips geographic coordinates accurately', () => {
    for (const p of [
      { lat: 28.6139, lon: 77.209 },
      { lat: 35.6762, lon: 139.6503 },
      { lat: 51.5074, lon: -0.1278 },
    ]) {
      const back = vec3ToLatLon(latLonToVec3(p, 2.5));
      close(back.lat, p.lat, 1e-8);
      close(back.lon, p.lon, 1e-8);
    }
  });

  it('interpolates great-circle flight paths via slerpLatLon', () => {
    const a = { lat: 28.6, lon: 77.2 };
    const b = { lat: 35.6, lon: 139.6 };
    const mid = slerpLatLon(a, b, 0.5);
    close(angularDistance(a, mid), angularDistance(mid, b), 1e-5);
  });

  it('computes real astronomical solar declination and subsolar point', () => {
    close(solarDeclination(new Date(Date.UTC(2025, 5, 21, 12))), 23.44, 0.3);
    close(equationOfTime(new Date(Date.UTC(2025, 10, 3, 12))), 16.4, 0.6);
    const p = subsolarPoint(new Date(Date.UTC(2025, 10, 3, 12)));
    expect(p.lon).toBeGreaterThan(-180);
    expect(p.lon).toBeLessThan(180);
  });

  it('enforces render budgets per motion tier and rail travel math', () => {
    expect(earthQuality('still').webgl).toBe(false);
    expect(earthQuality('lite').webgl).toBe(false);
    expect(earthQuality('full').webgl).toBe(true);
    expect(railTravel(800, 500, 20, 20)).toBe(340);
    expect(railTravel(400, 500, 10, 10)).toBe(0);
  });
});
