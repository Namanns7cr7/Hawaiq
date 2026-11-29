/**
 * Pure view-model helpers for the <LivingEarth> globe: which reading drives
 * the atmosphere shaders, where the camera should aim, and how keys map to
 * globe gestures. No React or WebGL here, so the rules are unit-testable.
 */

import type { CityPollutionSnapshot } from '@/lib/aqi/types';
import type { GlobeAnchor } from '@/lib/physics/globe';
import type { LatLon } from './geo';

const NO_CITY_READING = { aqi: 50, pm25: 15 } as const;

/** AQI/PM2.5 for the scrubbed forecast hour if one is selected and present, else "now". */
export function activeReading(
  city: CityPollutionSnapshot | null,
  hourOffset: number | null
): { aqi: number; pm25: number } {
  if (!city) return NO_CITY_READING;
  const point = typeof hourOffset === 'number' ? city.hourly[hourOffset] : undefined;
  return point ? { aqi: point.aqi, pm25: point.pm25 } : { aqi: city.aqi, pm25: city.pm25 };
}

/** Camera target: a route midpoint, else the selected city, else a slow-drifting overview. */
export function globeAnchorFor(
  route: { key: string; from: LatLon; to: LatLon } | null,
  city: Pick<CityPollutionSnapshot, 'id' | 'at'> | null,
  spinRadPerSec: number
): GlobeAnchor {
  if (route) {
    return {
      key: `route:${route.key}`,
      lat: (route.from.lat + route.to.lat) / 2,
      lon: (route.from.lon + route.to.lon) / 2,
      dist: 2.85,
      drift: 0,
    };
  }
  if (city) {
    return { key: `city:${city.id}`, lat: city.at.lat, lon: city.at.lon, dist: 2.55, drift: 0.35 };
  }
  return { key: 'overview', lat: 22, lon: 77, dist: 3.6, drift: (spinRadPerSec * 180) / Math.PI };
}

export type GlobeKeyAction =
  | { kind: 'nudge'; dx: number; dy: number }
  | { kind: 'zoom'; factor: number }
  | { kind: 'recenter' };

const NUDGE_STEP = 0.9;
const ZOOM_STEP = 0.85;

const KEY_ACTIONS: ReadonlyMap<string, GlobeKeyAction> = new Map<string, GlobeKeyAction>([
  ['ArrowLeft', { kind: 'nudge', dx: -NUDGE_STEP, dy: 0 }],
  ['ArrowRight', { kind: 'nudge', dx: NUDGE_STEP, dy: 0 }],
  ['ArrowUp', { kind: 'nudge', dx: 0, dy: NUDGE_STEP * 0.6 }],
  ['ArrowDown', { kind: 'nudge', dx: 0, dy: -NUDGE_STEP * 0.6 }],
  ['+', { kind: 'zoom', factor: ZOOM_STEP }],
  ['=', { kind: 'zoom', factor: ZOOM_STEP }],
  ['-', { kind: 'zoom', factor: 1 / ZOOM_STEP }],
  ['0', { kind: 'recenter' }],
  ['Home', { kind: 'recenter' }],
]);

/** Map a keyboard key to a globe gesture; zoom keys are ignored when zooming is disabled. */
export function globeKeyAction(key: string, zoomable: boolean): GlobeKeyAction | null {
  const action = KEY_ACTIONS.get(key);
  if (!action) return null;
  if (action.kind === 'zoom' && !zoomable) return null;
  return action;
}
