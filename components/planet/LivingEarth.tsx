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
  type CSSProperties,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from 'react';
import { useMotionTier } from '@/lib/useMotionTier';
import { activeReading, globeAnchorFor, globeKeyAction } from '@/lib/experience/globe-view';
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

  const reading = useMemo(() => activeReading(selectedCity, hourOffset), [selectedCity, hourOffset]);
  const computedVitality = vitality ?? vitalityFromAqi(reading.aqi);
  const computedSmog = smog ?? smogFromPm25(reading.pm25);

  const ownVitality = useRef(computedVitality);
  ownVitality.current = computedVitality;
  const vitalityRef = externalVitality ?? ownVitality;

  const ownSmog = useRef(computedSmog);
  ownSmog.current = computedSmog;
  const smogRef = externalSmog ?? ownSmog;

  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<GlobeBody | null>(null);

  const { coarse, tabVisible } = useDeviceSignals();
  const onLeaveNearby = useCallback(() => setReady(false), []);
  const { onScreen, near } = useViewportPresence(box, onLeaveNearby);
  const { settled, compact, tiny } = useSettledLayout(box);

  const quality = earthQuality(tier, { coarsePointer: coarse, compact });
  const use3d = quality.webgl && !failed && !tiny;
  const mount3d = use3d && near && settled;

  const ownAnchor = useMemo(
    () => globeAnchorFor(route, selectedCity, quality.spin),
    [selectedCity, route, quality.spin]
  );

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
    if (applyGlobeKey(bodyRef.current, e.key, zoomable)) e.preventDefault();
  };

  const posterAnchor = externalAnchor?.current ?? ownAnchor;
  const figureStyle: CSSProperties & Record<'--vitality', string> = {
    '--vitality': String(Math.max(0, Math.min(1, computedVitality))),
  };

  return (
    <figure className={`relative m-0 ${className}`} style={figureStyle}>
      <div
        ref={box}
        role="img"
        aria-label={globeAriaLabel(label, interactive && live, zoomable)}
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={interactive ? onKeyDown : undefined}
        className="relative h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--lime)]"
      >
        {/* Static/CSS poster fallback when WebGL is loading, disabled, or in reduced-motion mode */}
        <PosterFallback
          hidden={live}
          pulse={pulse}
          animatePulse={tier !== 'still'}
          spinning={tier === 'lite'}
          anchor={posterAnchor}
          size={posterSizeFor(posterAnchor.dist, posterSize)}
        />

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

/** CSS poster shown while WebGL loads, is unavailable, or motion is reduced; fades out once 3D is live. */
function PosterFallback({
  hidden,
  pulse,
  animatePulse,
  spinning,
  anchor,
  size,
}: {
  hidden: boolean;
  pulse: number;
  animatePulse: boolean;
  spinning: boolean;
  anchor: GlobeAnchor;
  size: string;
}) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center transition-opacity duration-700 ease-out"
      style={{ opacity: hidden ? 0 : 1, pointerEvents: 'none' }}
    >
      <div
        key={pulse}
        className={`flex h-full w-full items-center justify-center ${pulse > 0 && animatePulse ? styles.pulse : ''}`}
      >
        <EarthPoster center={{ lat: anchor.lat, lon: anchor.lon }} spinning={spinning} size={size} />
      </div>
    </div>
  );
}

/** Poster diameter tracks camera distance so the 2D fallback matches the 3D framing. */
function posterSizeFor(cameraDist: number, override: string | undefined): string {
  return override ?? `min(84%, ${Math.round((100 / cameraDist) * 2.35)}%)`;
}

/** Apply a keyboard gesture to the globe body; returns true if the key was handled. */
function applyGlobeKey(body: GlobeBody | null, key: string, zoomable: boolean): boolean {
  const action = body ? globeKeyAction(key, zoomable) : null;
  if (!body || !action) return false;
  switch (action.kind) {
    case 'nudge':
      body.nudge(action.dx, action.dy);
      break;
    case 'zoom':
      body.zoomBy(action.factor);
      break;
    case 'recenter':
      body.recenter();
      break;
  }
  return true;
}

/** Screen-reader description; keyboard instructions only once the 3D globe is live. */
function globeAriaLabel(label: string, keyboardActive: boolean, zoomable: boolean): string {
  if (!keyboardActive) return label;
  const zoomHint = zoomable ? ', plus and minus to zoom' : '';
  return `${label} Interactive: drag or use arrow keys to rotate${zoomHint}, 0 to recentre.`;
}

/** Coarse-pointer detection and tab visibility (pause rendering in background tabs). */
function useDeviceSignals(): { coarse: boolean; tabVisible: boolean } {
  const [coarse, setCoarse] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    setCoarse(window.matchMedia('(pointer: coarse)').matches);
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return { coarse, tabVisible };
}

/**
 * `onScreen`: within 120px of the viewport (drives the render loop).
 * `near`: within 75% of a viewport (drives mounting); leaving it unmounts the canvas.
 */
function useViewportPresence(
  box: RefObject<HTMLDivElement>,
  onLeaveNearby: () => void
): { onScreen: boolean; near: boolean } {
  const [onScreen, setOnScreen] = useState(true);
  const [near, setNear] = useState(true);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const visible = new IntersectionObserver(([e]) => setOnScreen(e?.isIntersecting ?? true), {
      rootMargin: '120px 0px',
    });
    const nearby = new IntersectionObserver(
      ([e]) => {
        const isNear = e?.isIntersecting ?? true;
        setNear(isNear);
        if (!isNear) onLeaveNearby();
      },
      { rootMargin: '75% 0px' }
    );
    visible.observe(el);
    nearby.observe(el);
    return () => {
      visible.disconnect();
      nearby.disconnect();
    };
  }, [box, onLeaveNearby]);
  return { onScreen, near };
}

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Measure the container once. Wide containers mount WebGL immediately; compact
 * ones wait for an idle slot so first paint is not blocked; tiny ones never mount 3D.
 */
function useSettledLayout(box: RefObject<HTMLDivElement>): { settled: boolean; compact: boolean; tiny: boolean } {
  const [settled, setSettled] = useState(false);
  const [compact, setCompact] = useState(false);
  const [tiny, setTiny] = useState(false);
  useEffect(() => {
    const width = box.current ? box.current.getBoundingClientRect().width : COMPACT_GLOBE_PX;
    setCompact(width < COMPACT_GLOBE_PX);
    setTiny(width < MIN_3D_GLOBE_PX);
    if (width >= COMPACT_GLOBE_PX) {
      setSettled(true);
      return;
    }
    const w: IdleWindow = window;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setSettled(true), { timeout: 900 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setSettled(true), 150);
    return () => window.clearTimeout(id);
  }, [box]);
  return { settled, compact, tiny };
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
