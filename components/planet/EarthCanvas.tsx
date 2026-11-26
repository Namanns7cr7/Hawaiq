'use client';

/**
 * HawaIQ WebGL Living Earth (Adapted from Carbonexo `components/planet/EarthCanvas.tsx`).
 *
 * Preserves Carbonexo's physical GlobeBody camera rig, off-main-thread
 * ImageBitmap texture decoding, real astronomical subsolar terminator,
 * drifting cloud deck, and great-circle Route arcs — and transforms the
 * surface overlay into a live global Air-Pollution Intelligence experience:
 *  - Geographically grounded 3D city AQI, PM2.5, and PM10 spikes
 *  - Concentric aerosol dispersion rings around polluted cities
 *  - Dynamic smog & vitality shader uniforms responding to the active city/hour
 *  - 24-hour time-scrubbing support (`hourOffset`)
 */

import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { latLonToVec3, slerpLatLon, angularDistance, type LatLon } from '@/lib/experience/geo';
import { subsolarPoint } from '@/lib/experience/sun';
import { EARTH_TEXTURES, type EarthQuality } from '@/lib/experience/quality';
import { GlobeBody, type GlobeAnchor } from '@/lib/physics/globe';
import { SPRINGS, stepSpring } from '@/lib/physics/spring';
import {
  aqiSpikeIntensity,
  getAqiBand,
  pm10SpikeIntensity,
  pm25SpikeIntensity,
} from '@/lib/aqi/epa';
import type { CityPollutionSnapshot, PollutionLayer } from '@/lib/aqi/types';
import { earthVertex, earthFragment, cloudFragment, atmosphereVertex, atmosphereFragment } from './shaders';

/** A transboundary aerosol plume or wind transport corridor drawn as a 3D great-circle arc. */
export interface RouteArc {
  key: string;
  from: LatLon;
  to: LatLon;
  color: string;
  pace?: number;
}

export interface EarthCanvasProps {
  quality: EarthQuality;
  anchorRef: MutableRefObject<GlobeAnchor>;
  bodyRef?: MutableRefObject<GlobeBody | null>;
  active: boolean;
  interactive: boolean;
  zoomable: boolean;
  layer: PollutionLayer;
  cities: CityPollutionSnapshot[];
  selectedCityId: string | null;
  onSelectCity?: (cityId: string) => void;
  /** Optional 0..23 hour index for time-based pollution scrubbing */
  hourOffset?: number | null;
  route?: RouteArc | null;
  onReady?: () => void;
  onContextLost?: () => void;
  vitalityRef?: MutableRefObject<number>;
  smogRef?: MutableRefObject<number>;
  background?: string;
}

const FOV = 35;

export default function EarthCanvas(props: EarthCanvasProps) {
  const { quality, onContextLost, anchorRef } = props;
  const a = anchorRef.current;
  const start = latLonToVec3({ lat: a.lat, lon: a.lon }, a.dist);

  return (
    <Canvas
      frameloop={props.active ? 'always' : 'never'}
      dpr={quality.dpr}
      camera={{ fov: FOV, near: 0.1, far: 200, position: start }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onContextLost?.();
        });
      }}
      style={{ touchAction: props.zoomable ? 'none' : 'pan-y', cursor: props.interactive ? 'grab' : undefined }}
    >
      <color attach="background" args={[props.background ?? '#030709']} />
      {quality.stars > 0 && <Stars radius={80} depth={40} count={quality.stars} factor={3.2} saturation={0} fade speed={0} />}
      <Suspense fallback={null}>
        <World {...props} />
      </Suspense>
      <PhysicsRig {...props} />
    </Canvas>
  );
}

// ─── Off-Main-Thread Texture Decoding (Preserved from Carbonexo) ─────────────

const BITMAP_DECODE =
  typeof createImageBitmap !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  !/^((?!chrome|android).)*safari/i.test(navigator.userAgent);

function useBitmapTextures(urls: string[]): THREE.Texture[] {
  const bitmaps = useLoader(THREE.ImageBitmapLoader, urls, (loader) => {
    loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  }) as ImageBitmap[];
  const textures = useMemo(
    () =>
      bitmaps.map((b) => {
        const t = new THREE.Texture(b);
        t.flipY = false;
        t.needsUpdate = true;
        return t;
      }),
    [bitmaps]
  );
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  return textures;
}

function useImageTextures(urls: string[]): THREE.Texture[] {
  return useTexture(urls);
}

const useEarthTextures = BITMAP_DECODE ? useBitmapTextures : useImageTextures;

function World({
  quality,
  layer,
  cities,
  selectedCityId,
  onSelectCity,
  hourOffset,
  route,
  onReady,
  vitalityRef,
  smogRef,
}: EarthCanvasProps) {
  const tex = EARTH_TEXTURES[quality.texture];
  const [day, night, water, clouds] = useEarthTextures([tex.day, tex.night, EARTH_TEXTURES.water, EARTH_TEXTURES.clouds]);

  useMemo(() => {
    day.colorSpace = THREE.SRGBColorSpace;
    night.colorSpace = THREE.SRGBColorSpace;
    for (const t of [day, night, water, clouds]) t.anisotropy = 8;
  }, [day, night, water, clouds]);

  const sunDir = useMemo(() => new THREE.Vector3(...latLonToVec3(subsolarPoint())), []);
  useEffect(() => {
    const id = window.setInterval(() => sunDir.set(...latLonToVec3(subsolarPoint())), 60_000);
    return () => window.clearInterval(id);
  }, [sunDir]);

  const vitality = useMemo(() => ({ value: vitalityRef?.current ?? 0.55 }), [vitalityRef]);
  const smog = useMemo(() => ({ value: smogRef?.current ?? 0.25 }), [smogRef]);

  const earthUniforms = useMemo(
    () => ({
      dayMap: { value: day },
      nightMap: { value: night },
      waterMap: { value: water },
      sunDir: { value: sunDir },
      vitality,
      smog,
    }),
    [day, night, water, sunDir, vitality, smog]
  );
  const cloudUniforms = useMemo(
    () => ({ cloudMap: { value: clouds }, sunDir: { value: sunDir }, opacity: { value: 0.85 }, smog }),
    [clouds, sunDir, smog]
  );
  const atmoUniforms = useMemo(() => ({ sunDir: { value: sunDir }, vitality, smog }), [sunDir, vitality, smog]);

  const cloudRef = useRef<THREE.Mesh>(null);
  const vSpring = useRef({ x: vitality.value, v: 0 });
  const sSpring = useRef({ x: smog.value, v: 0 });

  useFrame((_, dt) => {
    if (cloudRef.current) cloudRef.current.rotation.y += dt * 0.004;
    const targetV = vitalityRef?.current ?? 0.55;
    const targetS = smogRef?.current ?? 0.25;
    stepSpring(vSpring.current, targetV, SPRINGS.health, dt);
    stepSpring(sSpring.current, targetS, SPRINGS.health, dt);
    vitality.value = Math.max(0, Math.min(1, vSpring.current.x));
    smog.value = Math.max(0, Math.min(1, sSpring.current.x));
  });

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  const seg = quality.segments;
  const markers = useMemo(() => {
    if (layer === 'none') return [];
    return cities.map((c) => {
      const hrPoint =
        typeof hourOffset === 'number' && c.hourly[hourOffset]
          ? c.hourly[hourOffset]
          : null;
      const aqi = hrPoint ? hrPoint.aqi : c.aqi;
      const pm25 = hrPoint ? hrPoint.pm25 : c.pm25;
      const pm10 = hrPoint ? hrPoint.pm10 : c.pm10;
      const band = getAqiBand(aqi);

      let t = aqiSpikeIntensity(aqi);
      let metricLabel = `AQI ${aqi} · ${band.shortLabel}`;
      let subLabel = `PM2.5 ${pm25} · PM10 ${pm10} µg/m³`;

      if (layer === 'pm25') {
        t = pm25SpikeIntensity(pm25);
        metricLabel = `PM2.5 ${pm25} µg/m³`;
        subLabel = `AQI ${aqi} (${band.shortLabel})`;
      } else if (layer === 'pm10') {
        t = pm10SpikeIntensity(pm10);
        metricLabel = `PM10 ${pm10} µg/m³`;
        subLabel = `PM2.5 ${pm25} µg/m³ · AQI ${aqi}`;
      } else if (layer === 'smog') {
        t = pm25SpikeIntensity(pm25);
        metricLabel = `Aerosol Haze · PM2.5 ${pm25} µg/m³`;
        subLabel = `AQI ${aqi} · Boundary Layer ${hrPoint?.boundaryLayerMeters ?? 550}m`;
      }

      return {
        cityId: c.id,
        at: c.at,
        t,
        color: band.color,
        title: `${c.name}, ${c.country}`,
        metricLabel,
        subLabel,
        showHazePlume: layer === 'smog' || layer === 'pm25' || aqi > 110,
      };
    });
  }, [cities, layer, hourOffset]);

  return (
    <group>
      <mesh onPointerMove={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <sphereGeometry args={[1, seg, seg / 2]} />
        <shaderMaterial vertexShader={earthVertex} fragmentShader={earthFragment} uniforms={earthUniforms} />
      </mesh>

      {quality.clouds && (
        <mesh ref={cloudRef} raycast={() => null}>
          <sphereGeometry args={[1.008, seg, seg / 2]} />
          <shaderMaterial
            vertexShader={earthVertex}
            fragmentShader={cloudFragment}
            uniforms={cloudUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}

      <mesh raycast={() => null} scale={1.1}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial
          vertexShader={atmosphereVertex}
          fragmentShader={atmosphereFragment}
          uniforms={atmoUniforms}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>

      {markers.map((m) => (
        <PollutionMarker
          key={`${layer}-${m.cityId}`}
          {...m}
          selected={m.cityId === selectedCityId}
          onSelect={onSelectCity}
        />
      ))}

      {route && <Route key={route.key} route={route} />}
    </group>
  );
}

// ─── Geographically Grounded 3D Pollution Markers & Aerosol Plumes ───────────

const UP = new THREE.Vector3(0, 1, 0);

interface PollutionMarkerProps {
  cityId: string;
  at: LatLon;
  t: number;
  color: string;
  title: string;
  metricLabel: string;
  subLabel: string;
  showHazePlume: boolean;
  selected: boolean;
  onSelect?: (cityId: string) => void;
}

function PollutionMarker({
  cityId,
  at,
  t,
  color,
  title,
  metricLabel,
  subLabel,
  showHazePlume,
  selected,
  onSelect,
}: PollutionMarkerProps) {
  const [hover, setHover] = useState(false);
  const h = 0.03 + t * 0.18;
  const grow = useRef({ x: 0, v: 0 });
  const stem = useRef<THREE.Group>(null);
  const plumeRef = useRef<THREE.Mesh>(null);
  const delay = useRef(((at.lon + 180) / 360) * 0.45);

  const { position, quaternion } = useMemo(() => {
    const p = new THREE.Vector3(...latLonToVec3(at, 1.002));
    const q = new THREE.Quaternion().setFromUnitVectors(UP, p.clone().normalize());
    return { position: p, quaternion: q };
  }, [at]);

  useFrame((state, dt) => {
    if (delay.current > 0) {
      delay.current -= dt;
      return;
    }
    stepSpring(grow.current, 1, SPRINGS.zoom, dt);
    if (stem.current) stem.current.scale.set(1, Math.max(0.001, grow.current.x), 1);
    if (plumeRef.current && showHazePlume) {
      const pulse = 1 + 0.14 * Math.sin(state.clock.elapsedTime * 2.1 + at.lon * 0.05);
      plumeRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const lit = hover || selected;
  const plumeRadius = 0.018 + t * 0.045;

  return (
    <group position={position} quaternion={quaternion}>
      {/* Surface aerosol dispersion halo ring (tangent to the globe surface at the city's coordinates) */}
      {showHazePlume && (
        <mesh ref={plumeRef} position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <circleGeometry args={[plumeRadius, 24]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={lit ? 0.42 : 0.24}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Selected city targeting ring */}
      {selected && (
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[plumeRadius * 1.15, plumeRadius * 1.35, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} toneMapped={false} />
        </mesh>
      )}

      <group ref={stem} scale={[1, 0.001, 1]}>
        <mesh position={[0, h / 2, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.0048, 0.0048, h, 10]} />
          <meshBasicMaterial color={color} transparent opacity={lit ? 1 : 0.86} toneMapped={false} />
        </mesh>
        <mesh position={[0, h, 0]} raycast={() => null}>
          <sphereGeometry args={[lit ? 0.0145 : 0.01, 14, 10]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>

      {/* Generous invisible hit cylinder for mouse & touch accessibility */}
      <mesh
        position={[0, h / 2, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > 6) return;
          onSelect?.(cityId);
        }}
      >
        <cylinderGeometry args={[0.034, 0.034, h + 0.04, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {lit && (
        <Html
          position={[0, h + 0.032, 0]}
          center
          zIndexRange={[20, 0]}
          style={{ pointerEvents: 'none', transform: 'translateY(-32px)' }}
        >
          <div className="whitespace-nowrap rounded-[12px] border border-white/20 bg-[rgba(4,10,8,0.92)] px-3 py-2 text-white shadow-xl backdrop-blur-md">
            <div className="text-[12.5px] font-bold tracking-tight">{title}</div>
            <div className="font-mono text-[12px] font-bold" style={{ color }}>
              {metricLabel}
            </div>
            <div className="font-mono text-[10.5px] text-white/70">{subLabel}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

// ─── Transboundary Plume Transport Arcs (Preserved from Carbonexo Route) ────

const ARC_POINTS = 96;

function arcPoint(from: LatLon, to: LatLon, t: number, lift: number): THREE.Vector3 {
  const ll = slerpLatLon(from, to, t);
  return new THREE.Vector3(...latLonToVec3(ll, 1.005 + lift * Math.sin(Math.PI * t)));
}

function Route({ route }: { route: RouteArc }) {
  const lift = useMemo(() => 0.018 + 0.22 * (angularDistance(route.from, route.to) / 180), [route.from, route.to]);
  const geometry = useMemo(() => {
    const pts = Array.from({ length: ARC_POINTS + 1 }, (_, i) => arcPoint(route.from, route.to, i / ARC_POINTS, lift));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    g.setDrawRange(0, 0);
    return g;
  }, [route.from, route.to, lift]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const line = useMemo(
    () =>
      new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({ color: route.color, transparent: true, opacity: 0.95, toneMapped: false })
      ),
    [geometry, route.color]
  );
  useEffect(() => () => (line.material as THREE.Material).dispose(), [line]);

  const draw = useRef({ x: 0, v: 0 });
  const traveller = useRef<THREE.Mesh>(null);
  const lap = useRef(0);

  useFrame((_, dt) => {
    stepSpring(draw.current, 1, SPRINGS.camera, dt);
    const d = Math.max(0, Math.min(1, draw.current.x));
    geometry.setDrawRange(0, Math.ceil(d * ARC_POINTS) + 1);
    if (traveller.current) {
      if (d > 0.98) lap.current = (lap.current + dt * (route.pace ?? 0.25)) % 1;
      else lap.current = d;
      const k = lap.current;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      traveller.current.position.copy(arcPoint(route.from, route.to, e, lift));
    }
  });

  const fromP = useMemo(() => new THREE.Vector3(...latLonToVec3(route.from, 1.005)), [route.from]);
  const toP = useMemo(() => new THREE.Vector3(...latLonToVec3(route.to, 1.005)), [route.to]);

  return (
    <group>
      <primitive object={line} />
      {[fromP, toP].map((p, i) => (
        <mesh key={i} position={p} raycast={() => null}>
          <sphereGeometry args={[0.01, 12, 8]} />
          <meshBasicMaterial color={route.color} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={traveller} raycast={() => null}>
        <sphereGeometry args={[0.013, 16, 12]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </group>
  );
}

// ─── Physical GlobeBody Camera Rig (Preserved from Carbonexo) ────────────────

function PhysicsRig({ anchorRef, bodyRef, interactive, zoomable }: EarthCanvasProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const body = useMemo(() => new GlobeBody(anchorRef.current), [anchorRef]);
  const lastFrame = useRef(NaN);

  useEffect(() => {
    if (bodyRef) bodyRef.current = body;
    return () => {
      if (bodyRef) bodyRef.current = null;
    };
  }, [body, bodyRef]);

  useEffect(() => {
    if (!interactive) return;
    const el = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let last = { x: 0, y: 0, t: 0 };
    let pinch0 = 0;

    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        body.beginDrag(e.timeStamp);
        last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        el.style.cursor = 'grabbing';
      } else if (pointers.size === 2 && zoomable) {
        const [p, q] = Array.from(pointers.values());
        pinch0 = Math.hypot(p.x - q.x, p.y - q.y);
      }
    };
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && zoomable) {
        const [p, q] = Array.from(pointers.values());
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (pinch0 > 0 && d > 0) body.zoomBy(pinch0 / d);
        pinch0 = d;
        return;
      }
      const dt = Math.max(0.001, (e.timeStamp - last.t) / 1000);
      const dy = e.pointerType === 'touch' && !zoomable ? 0 : e.clientY - last.y;
      body.drag(e.clientX - last.x, dy, dt, el.clientHeight, FOV, e.timeStamp);
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    };
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size === 0) {
        body.endDrag(e.timeStamp);
        el.style.cursor = 'grab';
      } else {
        const p = Array.from(pointers.values())[0];
        last = { x: p.x, y: p.y, t: e.timeStamp };
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!zoomable) return;
      e.preventDefault();
      body.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022));
    };

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, body, interactive, zoomable]);

  useFrame((_, dt) => {
    body.setAnchor(anchorRef.current);
    body.step(dt);
    const { lat, lon } = body.latLon();
    camera.position.set(...latLonToVec3({ lat, lon }, body.distS.x));
    camera.lookAt(0, 0, 0);

    const fx = Math.round(body.frameS.x * 1000) / 1000;
    const fy = Math.round(body.frameYS.x * 1000) / 1000;
    const sig = fx * 7919 + fy;
    if (sig !== lastFrame.current) {
      lastFrame.current = sig;
      if (fx === 0 && fy === 0) camera.clearViewOffset();
      else camera.setViewOffset(size.width, size.height, -fx * size.width, fy * size.height, size.width, size.height);
    }
  });

  useEffect(() => {
    lastFrame.current = NaN;
  }, [size.width, size.height]);

  return null;
}
