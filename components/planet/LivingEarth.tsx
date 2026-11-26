'use client';

/**
 * <LivingEarth> — HawaIQ's 3D Atmospheric Pollution Globe Component
 * (Adapted from Carbonexo `components/planet/LivingEarth.tsx`).
 *
 * Preserves Carbonexo's lazy WebGL loading (`next/dynamic`, `ssr: false`),
 * IntersectionObserver viewport lifecycle, WebGL error boundary, CSS poster
 * fallback (`EarthPoster`) for `lite`/`still` motion tiers, keyboard controls,
 * and on-screen zoom buttons — while steering the camera and shader smog/vitality
 * uniforms from live city air-quality snapshots.
 */

import dynamic from 'next/dynamic';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { useMotionTier } from '@/lib/useMotionTier';
import { earthQuality, EARTH_IMAGERY_CREDIT } from '@/lib/experience/quality';
import type { GlobeAnchor, GlobeBody } from '@/lib/physics/globe';
import { smogFromPm25, vitalityFromAqi } from '@/lib/aqi/epa';
import type { CityPollutionSnapshot, PollutionLayer } from '@/lib/aqi/types';
import { EarthPoster } from './EarthPoster';
import styles from './planet.module.css';
import type { RouteArc } from './EarthCanvas';

export type { RouteArc } from './EarthCanvas';

const EarthCanvas = dynamic(() => import('./EarthCanvas'), { ssr: false, loading: () => null });

const COMPACT_GLOBE_PX = 720;
const MIN_3D_GLOBE_PX = 120;

export interface LivingEarthProps {
  cities: CityPollutionSnapshot[];
  selectedCityId?: string | null;
  onSelectCity?: (cityId: string) => void;
  layer?: PollutionLayer;
  hourOffset?: number | null;
  route?: RouteArc | null;
  anchorRef?: MutableRefObject<GlobeAnchor>;
  interactive?: boolean;
  zoomable?: boolean;
  label?: string;
  credit?: boolean;
  className?: string;
  vitality?: number;
  smog?: number;
  vitalityRef?: MutableRefObject<number>;
  smogRef?: MutableRefObject<number>;
  pulse?: number;
  background?: string;
  posterSize?: string;
}

export function LivingEarth({
  cities,
  selectedCityId = null,
  onSelectCity,
  layer = 'aqi',
  hourOffset = null,
  route = null,
  anchorRef: externalAnchor,
  interactive = true,
  zoomable = true,
  label = 'Interactive 3D globe of Earth showing real-time day/night illumination and city air pollution markers.',
  credit = false,
  className = '',
  vitality,
  smog,
  vitalityRef: externalVitality,
  smogRef: externalSmog,
  pulse = 0,
  background,
  posterSize,
}: LivingEarthProps) {
  const tier = useMotionTier();
  const selectedCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) ?? cities[0] ?? null,
    [cities, selectedCityId]
  );

  const activeAqi = useMemo(() => {
    if (!selectedCity) return 50;
    if (typeof hourOffset === 'number' && selectedCity.hourly[hourOffset]) {
      return selectedCity.hourly[hourOffset].aqi;
    }
    return selectedCity.aqi;
  }, [selectedCity, hourOffset]);

  const activePm25 = useMemo(() => {
    if (!selectedCity) return 15;
    if (typeof hourOffset === 'number' && selectedCity.hourly[hourOffset]) {
      return selectedCity.hourly[hourOffset].pm25;
    }
    return selectedCity.pm25;
  }, [selectedCity, hourOffset]);

  const computedVitality = vitality ?? vitalityFromAqi(activeAqi);
  const computedSmog = smog ?? smogFromPm25(activePm25);

  const ownVitality = useRef(computedVitality);
  ownVitality.current = computedVitality;
  const vitalityRef = externalVitality ?? ownVitality;

  const ownSmog = useRef(computedSmog);
  ownSmog.current = computedSmog;
  const smogRef = externalSmog ?? ownSmog;

  const [coarse, setCoarse] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [near, setNear] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<GlobeBody | null>(null);

  useEffect(() => {
    setCoarse(window.matchMedia('(pointer: coarse)').matches);
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const visible = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { rootMargin: '120px 0px' });
    const nearby = new IntersectionObserver(
      ([e]) => {
        setNear(e.isIntersecting);
        if (!e.isIntersecting) setReady(false);
      },
      { rootMargin: '75% 0px' }
    );
    visible.observe(el);
    nearby.observe(el);
    return () => {
      visible.disconnect();
      nearby.disconnect();
    };
  }, []);

  const [settled, setSettled] = useState(false);
  const [compact, setCompact] = useState(false);
  const [tiny, setTiny] = useState(false);
  useEffect(() => {
    const el = box.current;
    const width = el ? el.getBoundingClientRect().width : COMPACT_GLOBE_PX;
    setCompact(width < COMPACT_GLOBE_PX);
    setTiny(width < MIN_3D_GLOBE_PX);
    if (width >= COMPACT_GLOBE_PX) {
      setSettled(true);
      return;
    }
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setSettled(true), { timeout: 900 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setSettled(true), 150);
    return () => window.clearTimeout(id);
  }, []);

  const quality = earthQuality(tier, { coarsePointer: coarse, compact });
  const use3d = quality.webgl && !failed && !tiny;
  const mount3d = use3d && near && settled;

  const ownAnchor = useMemo<GlobeAnchor>(() => {
    if (route) {
      return {
        key: `route:${route.key}`,
        lat: (route.from.lat + route.to.lat) / 2,
        lon: (route.from.lon + route.to.lon) / 2,
        dist: 2.85,
        drift: 0,
      };
    }
    if (selectedCity) {
      return {
        key: `city:${selectedCity.id}`,
        lat: selectedCity.at.lat,
        lon: selectedCity.at.lon,
        dist: 2.55,
        drift: 0.35,
      };
    }
    return {
      key: 'overview',
      lat: 22,
      lon: 77,
      dist: 3.6,
      drift: (quality.spin * 180) / Math.PI,
    };
  }, [selectedCity, route, quality.spin]);

  const internalAnchor = useRef<GlobeAnchor>(ownAnchor);
  internalAnchor.current = ownAnchor;
  const anchorRef = externalAnchor ?? internalAnchor;

  useEffect(() => {
    if (pulse > 0) bodyRef.current?.nudge(0.55, 0.06);
  }, [pulse]);

  const onReady = useCallback(() => setReady(true), []);
  const onContextLost = useCallback(() => setFailed(true), []);

  const live = mount3d && ready;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const b = bodyRef.current;
    if (!b) return;
    const k = 0.9;
    const zoomKey = e.key === '+' || e.key === '=' || e.key === '-';
    if (zoomKey && !zoomable) return;
    const map: Record<string, () => void> = {
      ArrowLeft: () => b.nudge(-k, 0),
      ArrowRight: () => b.nudge(k, 0),
      ArrowUp: () => b.nudge(0, k * 0.6),
      ArrowDown: () => b.nudge(0, -k * 0.6),
      '+': () => b.zoomBy(0.85),
      '=': () => b.zoomBy(0.85),
      '-': () => b.zoomBy(1 / 0.85),
      '0': () => b.recenter(),
      Home: () => b.recenter(),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  const posterAnchor = externalAnchor ? externalAnchor.current : ownAnchor;

  return (
    <figure
      className={`relative m-0 ${className}`}
      style={{ '--vitality': String(Math.max(0, Math.min(1, computedVitality))) } as React.CSSProperties}
    >
      <div
        ref={box}
        role="img"
        aria-label={
          interactive && live
            ? `${label} Interactive: drag or use arrow keys to rotate${zoomable ? ', plus and minus to zoom' : ''}, 0 to recentre.`
            : label
        }
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={interactive ? onKeyDown : undefined}
        className="relative h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--lime)]"
      >
        {/* Static/CSS poster fallback when WebGL is loading, disabled, or in reduced-motion mode */}
        <div
          className="absolute inset-0 flex items-center justify-center transition-opacity duration-700 ease-out"
          style={{ opacity: live ? 0 : 1, pointerEvents: 'none' }}
        >
          <div
            key={pulse}
            className={`flex h-full w-full items-center justify-center ${pulse > 0 && tier !== 'still' ? styles.pulse : ''}`}
          >
            <EarthPoster
              center={{ lat: posterAnchor.lat, lon: posterAnchor.lon }}
              spinning={tier === 'lite'}
              size={posterSize ?? `min(84%, ${Math.round((100 / posterAnchor.dist) * 2.35)}%)`}
            />
          </div>
        </div>

        {mount3d && (
          <div className="absolute inset-0 transition-opacity duration-700 ease-out" style={{ opacity: ready ? 1 : 0 }}>
            <WebGLBoundary onError={onContextLost}>
              <EarthCanvas
                quality={quality}
                anchorRef={anchorRef}
                bodyRef={bodyRef}
                active={onScreen && tabVisible}
                interactive={interactive}
                zoomable={zoomable}
                layer={layer}
                cities={cities}
                selectedCityId={selectedCityId}
                onSelectCity={onSelectCity}
                hourOffset={hourOffset}
                route={route}
                onReady={onReady}
                onContextLost={onContextLost}
                vitalityRef={vitalityRef}
                smogRef={smogRef}
                background={background}
              />
            </WebGLBoundary>
          </div>
        )}
      </div>

      {zoomable && (
        <div className="absolute bottom-4 right-4 z-[3] flex flex-col overflow-hidden rounded-[12px] border border-white/15 bg-[rgba(4,10,8,0.78)] text-white backdrop-blur-md">
          <ZoomButton label="Zoom in" onClick={() => bodyRef.current?.zoomBy(0.8)}>
            +
          </ZoomButton>
          <ZoomButton label="Zoom out" onClick={() => bodyRef.current?.zoomBy(1.25)}>
            −
          </ZoomButton>
          <ZoomButton label="Recentre on selected city" onClick={() => bodyRef.current?.recenter()}>
            ⌖
          </ZoomButton>
        </div>
      )}

      {credit && (
        <figcaption className="pointer-events-none absolute inset-x-0 bottom-2 px-4 text-center font-mono text-[10px] leading-[1.5] text-white/45">
          {EARTH_IMAGERY_CREDIT} Atmospheric haze & markers reflect station/grid AQI data (illustrative dispersion radius).
        </figcaption>
      )}
    </figure>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center border-white/10 text-[16px] font-bold transition-colors hover:bg-white/15 focus-visible:bg-white/20 focus-visible:outline-none [&:not(:last-child)]:border-b"
    >
      {children}
    </button>
  );
}

class WebGLBoundary extends Component<{ onError: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[LivingEarth] 3D globe failed; falling back to static EarthPoster.', error);
    this.props.onError();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
