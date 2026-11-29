import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCitySeedById } from './cities';
import { getAllCitiesPollutionSnapshots, getCityPollutionSnapshot } from './live-service';

/**
 * Provider-adapter tests. Only the network boundary (`fetch`) is stubbed; the
 * real response parsing, AQI computation, fallbacks and caching run as-is.
 */

type FetchStub = ReturnType<typeof vi.fn<(input: string, init?: RequestInit) => Promise<Response>>>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function openMeteoBody(overrides: { current?: unknown; hourly?: unknown } = {}) {
  const time = Array.from({ length: 24 }, (_, h) => `2026-11-26T${String(h).padStart(2, '0')}:00`);
  return {
    current: { pm2_5: 87.46, pm10: 160.04, nitrogen_dioxide: 41.25, ozone: 22.55, us_aqi: 167.4 },
    hourly: {
      time,
      pm2_5: time.map((_, h) => 50 + h),
      pm10: time.map((_, h) => 90 + h),
      nitrogen_dioxide: time.map(() => 30),
      ozone: time.map(() => 20),
      us_aqi: time.map((_, h) => 120 + h + 0.4),
    },
    ...overrides,
  };
}

let fetchMock: FetchStub;

beforeEach(() => {
  fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('GOOGLE_MAPS_AIR_QUALITY_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('getCityPollutionSnapshot — Open-Meteo adapter', () => {
  it('maps a valid live response into the snapshot schema with 1-decimal µg/m³ and provider AQI', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(openMeteoBody()));
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });

    expect(snap.source.provider).toBe('open-meteo-live');
    expect(snap.source.isLive).toBe(true);
    expect(snap.pm25).toBe(87.5);
    expect(snap.pm10).toBe(160);
    expect(snap.no2).toBe(41.3);
    expect(snap.o3).toBe(22.6);
    expect(snap.aqi).toBe(167);
    expect(snap.co).toBe(Number((0.25 + 87.5 * 0.008).toFixed(2)));
    expect(snap.hourly).toHaveLength(24);
    expect(snap.hourly[5]).toMatchObject({ hour: 5, label: '05:00', pm25: 55, pm10: 95, aqi: 125 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('air-quality-api.open-meteo.com');
  });

  it('computes AQI from concentrations when the provider AQI is missing or non-positive', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(openMeteoBody({ current: { pm2_5: 35.5, pm10: 20, nitrogen_dioxide: 10, ozone: 10, us_aqi: 0 } }))
    );
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });
    // 35.5 µg/m³ PM2.5 is the first value of the EPA "USG" band (AQI 101).
    expect(snap.aqi).toBe(101);
    expect(snap.dominantPollutant).toBe('PM2.5');
  });

  it('fills missing hourly entries with the current reading', async () => {
    const pm25Series: (number | null)[] = Array.from({ length: 24 }, (_, h) => 50 + h);
    pm25Series[3] = null;
    const body = openMeteoBody();
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ ...body, hourly: { ...(body.hourly as Record<string, unknown>), pm2_5: pm25Series } })
    );
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });
    expect(snap.hourly[3]?.pm25).toBe(87.5);
  });

  it('falls back to the diurnal profile when the hourly series is shorter than 24 hours', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(openMeteoBody({ hourly: { time: ['2026-11-26T00:00'], pm2_5: [10] } }))
    );
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });
    expect(snap.source.provider).toBe('open-meteo-live');
    expect(snap.hourly).toHaveLength(24);
    expect(snap.hourly.every((h) => h.pm25 !== 10)).toBe(true);
  });

  it.each([
    ['no current block', { hourly: {} }],
    ['current without any particulate reading', { current: { ozone: 30 } }],
    ['current with non-numeric particulates', { current: { pm2_5: '87', pm10: null } }],
    ['a JSON array instead of an object', []],
    ['null', null],
  ])('uses the calibrated reference baseline when the response has %s', async (_label, body) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(body));
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });
    expect(snap.source.provider).toBe('calibrated-reference-baseline');
    expect(snap.source.isLive).toBe(false);
    expect(snap.hourly).toHaveLength(24);
  });

  it('uses the reference baseline on HTTP errors, network failures and malformed JSON', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: true }, 503));
    expect((await getCityPollutionSnapshot('delhi', { forceRefresh: true })).source.isLive).toBe(false);

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect((await getCityPollutionSnapshot('delhi', { forceRefresh: true })).source.isLive).toBe(false);

    fetchMock.mockResolvedValueOnce(new Response('<html>gateway</html>', { status: 200 }));
    expect((await getCityPollutionSnapshot('delhi', { forceRefresh: true })).source.isLive).toBe(false);
  });

  it('never touches the network when allowNetwork is false', async () => {
    const snap = await getCityPollutionSnapshot('london', { forceRefresh: true, allowNetwork: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(snap.id).toBe('london');
    expect(snap.source.provider).toBe('calibrated-reference-baseline');
  });

  it('serves repeat requests from the TTL cache without another upstream call', async () => {
    fetchMock.mockResolvedValue(jsonResponse(openMeteoBody()));
    const first = await getCityPollutionSnapshot('tokyo', { forceRefresh: true });
    const second = await getCityPollutionSnapshot('tokyo');
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('resolves unknown city ids to the first seed rather than failing', async () => {
    const snap = await getCityPollutionSnapshot('atlantis', { forceRefresh: true, allowNetwork: false });
    expect(snap.id).toBe('delhi');
  });
});

describe('getCityPollutionSnapshot — Google Air Quality adapter', () => {
  it('prefers Google when a key is configured and reads pollutant concentrations by code', async () => {
    vi.stubEnv('GOOGLE_MAPS_AIR_QUALITY_API_KEY', 'test-key');
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        pollutants: [
          { code: 'PM25', concentration: { value: 61.26 } },
          { code: 'pm10', concentration: { value: 99.94 } },
          { code: 'no2', concentration: { value: 'bad' } },
        ],
      })
    );
    const seed = getCitySeedById('delhi');
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });

    expect(snap.source.provider).toBe('google-air-quality');
    expect(snap.pm25).toBe(61.3);
    expect(snap.pm10).toBe(99.9);
    // Invalid / missing pollutants fall back to the seed's calibrated baseline.
    expect(snap.no2).toBe(seed?.baseNo2);
    expect(snap.o3).toBe(seed?.baseO3);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('airquality.googleapis.com');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('falls through to Open-Meteo when Google returns an error', async () => {
    vi.stubEnv('GOOGLE_MAPS_AIR_QUALITY_API_KEY', 'test-key');
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 403));
    fetchMock.mockResolvedValueOnce(jsonResponse(openMeteoBody()));
    const snap = await getCityPollutionSnapshot('delhi', { forceRefresh: true });
    expect(snap.source.provider).toBe('open-meteo-live');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('getAllCitiesPollutionSnapshots', () => {
  it('returns every seed once with the focus city first-class and no extra network calls', async () => {
    const all = await getAllCitiesPollutionSnapshots('paris', { allowNetwork: false });
    const ids = all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('paris');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
