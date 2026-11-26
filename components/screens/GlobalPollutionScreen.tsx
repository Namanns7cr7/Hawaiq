'use client';

/**
 * Screen 1 — Global Pollution Intelligence
 *
 * Real-time air quality intelligence dashboard integrated with the Carbonexo-powered
 * 3D WebGL Living Earth globe:
 *  - Live 28-city global mesh with 3D AQI, PM2.5, PM10, and Smog Aerosol layer controls
 *  - Interactive 24-hour diurnal boundary-layer time slider (00:00..23:00 + Live Now)
 *  - Regional transboundary aerosol corridor arcs (Indo-Gangetic Plume, Shamal Dust, etc.)
 *  - Detailed city telemetry panel with WHO 2021 comparison, 24h forecast chart,
 *    and 1-click transition to Family Planner, Digital Twin, Home Air Lab, and AI Assistant.
 */

import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CalendarClock,
  Clock,
  Compass,
  Droplets,
  Globe2,
  Home,
  Layers,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import { LivingEarth, type RouteArc } from '@/components/planet/LivingEarth';
import { MagneticButton, TactileCard } from '@/components/physics';
import { GlassCard } from '@/components/GlassCard';
import { getAqiBand, smogFromPm25, vitalityFromAqi, whoPm25Multiple } from '@/lib/aqi/epa';
import type { PollutionLayer } from '@/lib/aqi/types';
import { useHawaIQ } from '@/lib/hawaiq-context';

const LAYER_OPTIONS: { id: PollutionLayer; label: string; desc: string }[] = [
  { id: 'aqi', label: 'US EPA AQI', desc: 'Composite index (0–500)' },
  { id: 'pm25', label: 'Fine PM2.5', desc: 'Alveolar particulates (µg/m³)' },
  { id: 'pm10', label: 'Coarse PM10', desc: 'Thoracic dust & smoke (µg/m³)' },
  { id: 'smog', label: 'Smog & Haze', desc: 'Boundary-layer aerosol dispersion' },
];

export function GlobalPollutionScreen() {
  const { cities, corridors, selectedCity, selectCity } = useHawaIQ();
  const [layer, setLayer] = useState<PollutionLayer>('aqi');
  const [hourOffset, setHourOffset] = useState<number | null>(null);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'high' | 'low' | 'name'>('high');
  const [pulseCount, setPulseCount] = useState<number>(0);

  const activeHourlyPoint =
    typeof hourOffset === 'number' && selectedCity.hourly[hourOffset]
      ? selectedCity.hourly[hourOffset]
      : null;

  const displayAqi = activeHourlyPoint ? activeHourlyPoint.aqi : selectedCity.aqi;
  const displayPm25 = activeHourlyPoint ? activeHourlyPoint.pm25 : selectedCity.pm25;
  const displayPm10 = activeHourlyPoint ? activeHourlyPoint.pm10 : selectedCity.pm10;
  const displayNo2 = activeHourlyPoint ? activeHourlyPoint.no2 : selectedCity.no2;
  const displayO3 = activeHourlyPoint ? activeHourlyPoint.o3 : selectedCity.o3;
  const displayWind = activeHourlyPoint ? activeHourlyPoint.windKph : selectedCity.windKph;
  const displayHumidity = activeHourlyPoint ? activeHourlyPoint.humidityPct : selectedCity.humidityPct;
  const displayPbl = activeHourlyPoint ? activeHourlyPoint.boundaryLayerMeters : 620;

  const band = getAqiBand(displayAqi);
  const whoMult = whoPm25Multiple(displayPm25);

  const activeCorridor = useMemo(
    () => corridors.find((c) => c.id === selectedCorridorId) ?? null,
    [corridors, selectedCorridorId]
  );

  const routeArc: RouteArc | null = useMemo(() => {
    if (!activeCorridor) return null;
    return {
      key: activeCorridor.id,
      from: activeCorridor.from,
      to: activeCorridor.to,
      color: activeCorridor.color,
      pace: 0.24,
    };
  }, [activeCorridor]);

  const regions = useMemo(() => {
    const set = new Set(cities.map((c) => c.region));
    return ['ALL', ...Array.from(set)];
  }, [cities]);

  const filteredCities = useMemo(() => {
    const list =
      regionFilter === 'ALL' ? [...cities] : cities.filter((c) => c.region === regionFilter);
    if (sortBy === 'high') list.sort((a, b) => b.aqi - a.aqi);
    if (sortBy === 'low') list.sort((a, b) => a.aqi - b.aqi);
    if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [cities, regionFilter, sortBy]);

  const safestHour = useMemo(() => {
    return [...selectedCity.hourly].sort((a, b) => a.pm25 - b.pm25)[0] ?? selectedCity.hourly[14];
  }, [selectedCity.hourly]);

  const worstHour = useMemo(() => {
    return [...selectedCity.hourly].sort((a, b) => b.pm25 - a.pm25)[0] ?? selectedCity.hourly[8];
  }, [selectedCity.hourly]);

  const handleSelectCity = (id: string) => {
    setSelectedCorridorId(null);
    selectCity(id);
    setPulseCount((p) => p + 1);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Top Cinematic Hero Header + 3D Globe Command Stage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left/Center 7 Cols: Interactive Carbonexo 3D Globe Stage */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="relative overflow-hidden rounded-[26px] border border-border bg-[#030709] shadow-card">
            {/* Top Overlay Badge inside Globe Viewport */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
              <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[rgba(4,10,8,0.82)] px-3.5 py-2.5 text-white backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: band.color, boxShadow: `0 0 12px ${band.color}` }}
                  />
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                    {hourOffset === null ? 'Live Atmospheric Telemetry' : `Diurnal Forecast · ${String(hourOffset).padStart(2, '0')}:00 Local`}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <h1 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                    {selectedCity.name}, {selectedCity.country}
                  </h1>
                  <span
                    data-testid="active-city-aqi-badge"
                    className="rounded-lg px-2 py-0.5 font-mono text-sm font-extrabold"
                    style={{ backgroundColor: band.bgSoft, color: band.color, border: `1px solid ${band.borderColor}` }}
                  >
                    AQI {displayAqi} · {band.shortLabel}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-white/65">
                  Lat {selectedCity.at.lat.toFixed(2)}° · Lon {selectedCity.at.lon.toFixed(2)}° · {selectedCity.region}
                </p>
              </div>

              {/* Layer Switcher Pills */}
              <div
                role="tablist"
                aria-label="3D Globe Pollution Layers"
                className="pointer-events-auto flex flex-wrap gap-1 rounded-2xl border border-white/15 bg-[rgba(4,10,8,0.84)] p-1.5 backdrop-blur-md"
              >
                {LAYER_OPTIONS.map((opt) => {
                  const active = layer === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLayer(opt.id)}
                      className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all ${
                        active
                          ? 'bg-lime text-[#06140e] shadow-glow-lime'
                          : 'text-white/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* The 3D WebGL Living Earth Globe */}
            <div data-testid="hawaiq-globe-stage" className="relative h-[440px] w-full sm:h-[540px]">
              <LivingEarth
                className="h-full w-full"
                cities={cities}
                selectedCityId={selectedCity.id}
                onSelectCity={handleSelectCity}
                layer={layer}
                hourOffset={hourOffset}
                route={routeArc}
                interactive
                zoomable
                credit
                pulse={pulseCount}
                vitality={vitalityFromAqi(displayAqi)}
                smog={smogFromPm25(displayPm25)}
                background="#030709"
                label={`3D Living Earth centered on ${selectedCity.name} showing ${layer.toUpperCase()} pollution overlay. Current AQI is ${displayAqi}, PM2.5 is ${displayPm25} micrograms per cubic meter.`}
              />
            </div>

            {/* Bottom 24-Hour Time Scrubber & Transboundary Plume Bar */}
            <div className="border-t border-white/10 bg-[rgba(5,13,10,0.94)] px-4 py-3.5 text-white backdrop-blur-xl sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-lime" />
                  <span className="text-xs font-bold">24-Hour Diurnal Boundary-Layer Scrubber:</span>
                  <button
                    type="button"
                    onClick={() => setHourOffset(null)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                      hourOffset === null
                        ? 'bg-lime text-[#07150f]'
                        : 'border border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
                    }`}
                  >
                    Live Now
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <label htmlFor="globe-hour-slider" className="sr-only">
                    Scrub hour of day
                  </label>
                  <input
                    id="globe-hour-slider"
                    data-testid="globe-hour-slider"
                    type="range"
                    min={0}
                    max={23}
                    value={hourOffset ?? 12}
                    onChange={(e) => setHourOffset(Number(e.target.value))}
                    className="h-2 w-44 cursor-pointer accent-emerald-400 sm:w-56"
                  />
                  <span className="w-24 text-right font-mono text-xs font-bold text-emerald-300">
                    {hourOffset === null ? 'Real-Time' : `${String(hourOffset).padStart(2, '0')}:00 Local`}
                  </span>
                </div>
              </div>

              {/* Transboundary Aerosol Transport Corridors */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                <span className="mr-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-white/60">
                  <Layers className="h-3 w-3 text-lime" /> Aerosol Corridors:
                </span>
                {corridors.map((c) => {
                  const active = selectedCorridorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCorridorId(active ? null : c.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        active
                          ? 'bg-white text-[#06140f] font-bold'
                          : 'border border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
              {activeCorridor && (
                <p className="mt-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/85">
                  <strong>{activeCorridor.name}:</strong> {activeCorridor.description} Dominant aerosol:{' '}
                  <span className="font-mono text-emerald-300">{activeCorridor.dominantAerosol}</span>.
                </p>
              )}
            </div>
          </div>

          {/* 24-Hour Hourly PM2.5 & Boundary-Layer Trajectory Card */}
          <GlassCard className="p-5" hoverEffect={false}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  24-Hour Particulate &amp; Mixing-Layer Profile — {selectedCity.name}
                </h2>
                <p className="text-xs text-muted">
                  Click any hour bar to inspect that time slice on the 3D globe. Safest daylight trough:{' '}
                  <strong className="text-lime">{safestHour.label} ({safestHour.pm25} µg/m³)</strong> · Peak inversion:{' '}
                  <strong className="text-rose">{worstHour.label} ({worstHour.pm25} µg/m³)</strong>
                </p>
              </div>
              <span className="rounded-lg border border-border bg-surface2 px-2.5 py-1 font-mono text-[11px] text-muted">
                Mixing Ceiling: {displayPbl}m
              </span>
            </div>

            {/* Interactive 24-Bar Hourly Histogram */}
            <div className="mt-4 grid h-32 grid-cols-24 items-end gap-1 pt-4" role="list" aria-label="24-hour PM2.5 profile">
              {selectedCity.hourly.map((pt) => {
                const maxPm = Math.max(...selectedCity.hourly.map((h) => h.pm25), 40);
                const heightPct = Math.max(10, Math.round((pt.pm25 / maxPm) * 100));
                const ptBand = getAqiBand(pt.aqi);
                const isSelected = hourOffset === pt.hour;
                return (
                  <button
                    key={pt.hour}
                    type="button"
                    role="listitem"
                    aria-label={`${pt.label}: PM2.5 ${pt.pm25} µg/m³, AQI ${pt.aqi}`}
                    onClick={() => setHourOffset(pt.hour)}
                    className={`group relative flex h-full flex-col justify-end rounded-t transition-transform hover:scale-y-105 focus-visible:outline-none ${
                      isSelected ? 'ring-2 ring-white' : ''
                    }`}
                  >
                    <div
                      className="w-full rounded-t transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: ptBand.color,
                        opacity: isSelected ? 1 : 0.78,
                      }}
                    />
                    <span className="mt-1 text-center font-mono text-[9px] text-muted">
                      {pt.hour % 3 === 0 ? String(pt.hour).padStart(2, '0') : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>
        </div>

        {/* Right 5 Cols: Active City Telemetry, Family Advisory & Global 28-City Explorer */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Selected City Atmospheric Intelligence Card */}
          <GlassCard className="p-5 sm:p-6" hoverEffect={false}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-lime">
                  Screen 1 · Atmospheric Diagnostics
                </span>
                <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-text">
                  {selectedCity.name} Air Shed
                </h2>
                <p className="text-xs text-muted">{selectedCity.source.stationNote}</p>
              </div>
              <div
                className="flex flex-col items-end rounded-2xl px-3.5 py-2 text-right"
                style={{ backgroundColor: band.bgSoft, border: `1px solid ${band.borderColor}` }}
              >
                <span className="font-mono text-[10px] font-bold uppercase" style={{ color: band.color }}>
                  US EPA AQI
                </span>
                <span className="font-display text-3xl font-extrabold leading-none" style={{ color: band.color }}>
                  {displayAqi}
                </span>
                <span className="mt-0.5 text-[11px] font-bold" style={{ color: band.color }}>
                  {band.shortLabel}
                </span>
              </div>
            </div>

            {/* 4 Core Pollutant Gauges */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <PollutantTile
                label="PM2.5 (Fine)"
                value={`${displayPm25}`}
                unit="µg/m³"
                sub={`${whoMult}× WHO 24h`}
                highlight={displayPm25 > 35.4 ? '#f87171' : '#34d399'}
              />
              <PollutantTile
                label="PM10 (Coarse)"
                value={`${displayPm10}`}
                unit="µg/m³"
                sub={`${(displayPm10 / 45).toFixed(1)}× WHO 24h`}
                highlight={displayPm10 > 154 ? '#fb923c' : '#2dd4bf'}
              />
              <PollutantTile
                label="NO₂ (Traffic)"
                value={`${displayNo2}`}
                unit="µg/m³"
                sub="Combustion"
                highlight="#818cf8"
              />
              <PollutantTile
                label="O₃ (Ozone)"
                value={`${displayO3}`}
                unit="µg/m³"
                sub="Photochemical"
                highlight="#fbbf24"
              />
            </div>

            {/* Meteorological Context Bar */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface2 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Thermometer className="h-4 w-4 text-amber" />
                <div>
                  <div className="text-[10.5px] text-muted">Temp</div>
                  <div className="font-mono font-bold text-text">{selectedCity.temperatureC}°C</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Wind className="h-4 w-4 text-teal" />
                <div>
                  <div className="text-[10.5px] text-muted">Wind Dispersion</div>
                  <div className="font-mono font-bold text-text">{displayWind} km/h</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-blue" />
                <div>
                  <div className="text-[10.5px] text-muted">Humidity</div>
                  <div className="font-mono font-bold text-text">{displayHumidity}%</div>
                </div>
              </div>
            </div>

            {/* Grounded Family Health Guidance */}
            <div className="mt-4 rounded-2xl border border-border bg-surface2 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-text">
                <AlertTriangle className="h-4 w-4" style={{ color: band.color }} />
                <span>Household Exposure Guidance ({band.label})</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{band.familyGuidance}</p>
            </div>

            {/* Quick-Launch Magnetic CTAs into Screens 2, 3, 4, 5 */}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <MagneticButton
                href="/planner"
                strength={6}
                className="w-full rounded-xl bg-lime px-3.5 py-2.5 text-xs font-extrabold text-[#07150f]"
              >
                <CalendarClock className="h-4 w-4" />
                <span>Plan Family Routine</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </MagneticButton>
              <MagneticButton
                href="/twin"
                strength={6}
                className="w-full rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-bold text-text hover:border-lime/50"
              >
                <Activity className="h-4 w-4 text-lime" />
                <span>Exposure Digital Twin</span>
              </MagneticButton>
              <MagneticButton
                href="/home-lab"
                strength={6}
                className="w-full rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-bold text-text hover:border-lime/50"
              >
                <Home className="h-4 w-4 text-teal" />
                <span>Home Air Lab (CADR)</span>
              </MagneticButton>
              <MagneticButton
                href="/assistant"
                strength={6}
                className="w-full rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-bold text-text hover:border-lime/50"
              >
                <Bot className="h-4 w-4 text-violet" />
                <span>Ask HawaIQ Assistant</span>
              </MagneticButton>
            </div>

            {/* Data Provenance Footer */}
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 font-mono text-[10.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-lime" />
                Source: {selectedCity.source.label}
              </span>
              <a
                href={selectedCity.source.url}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-text"
              >
                API Docs
              </a>
            </div>
          </GlassCard>

          {/* Global 28-City Interactive Leaderboard (Accessible Twin of the 3D Globe) */}
          <GlassCard className="p-5" hoverEffect={false}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-text">
                  Global City Monitoring Mesh ({filteredCities.length} Cities)
                </h3>
                <p className="text-xs text-muted">
                  Select any city to fly the 3D globe camera to its coordinates
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor="region-filter" className="sr-only">
                  Filter by region
                </label>
                <select
                  id="region-filter"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="rounded-lg border border-border bg-[#091812] px-2 py-1 text-xs font-semibold text-white"
                >
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r === 'ALL' ? 'All Regions' : r}
                    </option>
                  ))}
                </select>
                <label htmlFor="city-sort" className="sr-only">
                  Sort cities
                </label>
                <select
                  id="city-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'high' | 'low' | 'name')}
                  className="rounded-lg border border-border bg-[#091812] px-2 py-1 text-xs font-semibold text-white"
                >
                  <option value="high">Highest AQI</option>
                  <option value="low">Cleanest Air</option>
                  <option value="name">A–Z</option>
                </select>
              </div>
            </div>

            <ul
              data-testid="global-city-list"
              className="cx-scroll mt-3.5 max-h-[260px] space-y-1.5 overflow-y-auto pr-1"
              aria-label="Global Cities Air Quality List"
            >
              {filteredCities.map((c) => {
                const cBand = getAqiBand(c.aqi);
                const isSelected = c.id === selectedCity.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      data-testid={`city-row-${c.id}`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectCity(c.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-all ${
                        isSelected
                          ? 'border border-lime/50 bg-lime/15 shadow-sm'
                          : 'border border-transparent bg-surface2 hover:border-border hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-bold text-text">
                            {c.name}, {c.country}
                          </span>
                          <span className="font-mono text-[10px] text-muted">{c.region}</span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10.5px] text-muted">
                          PM2.5 {c.pm25} µg/m³ · PM10 {c.pm10} µg/m³ · {c.dominantPollutant}
                        </div>
                      </div>
                      <span
                        className="shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold"
                        style={{ backgroundColor: cBand.bgSoft, color: cBand.color }}
                      >
                        AQI {c.aqi}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </GlassCard>
        </div>
      </div>

      {/* Bottom 4-Pillar Platform Overview Cards */}
      <section aria-label="HawaIQ Intelligence Suite" className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TactileCard className="rounded-[22px] border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-lime">Screen 2</span>
            <CalendarClock className="h-5 w-5 text-lime" />
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-text">AI Family Routine Planner</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Gemini-grounded daily schedules tailored to toddlers, school children, seniors, and asthmatic family members around {selectedCity.name}’s {safestHour.label} clean window.
          </p>
        </TactileCard>

        <TactileCard className="rounded-[22px] border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-teal">Screen 3</span>
            <Activity className="h-5 w-5 text-teal" />
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-text">Exposure Digital Twin</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Deterministic before-and-after respiratory dosimetry (µg/day inhaled PM2.5 &amp; PM10) using US EPA Exposure Factors Handbook ventilation rates.
          </p>
        </TactileCard>

        <TactileCard className="rounded-[22px] border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber">Screen 4</span>
            <Home className="h-5 w-5 text-amber" />
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-text">Home Air Lab</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Single-zone indoor mass-balance modeling and budget-aware CADR sizing from $0 ventilation protocols to DIY Corsi-Rosenthal and H13 HEPA systems.
          </p>
        </TactileCard>

        <TactileCard className="rounded-[22px] border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-violet">Screen 5</span>
            <Sparkles className="h-5 w-5 text-violet" />
          </div>
          <h3 className="mt-2 font-display text-lg font-bold text-text">HawaIQ Assistant</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Conversational AI executing live server-side tools with strict anti-hallucination guardrails: zero invented AQI readings or clinical claims.
          </p>
        </TactileCard>
      </section>
    </div>
  );
}

function PollutantTile({
  label,
  value,
  unit,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  unit: string;
  sub: string;
  highlight: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface2 p-3">
      <div className="text-[11px] font-semibold text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="font-display text-2xl font-extrabold" style={{ color: highlight }}>
          {value}
        </span>
        <span className="font-mono text-[10px] text-muted">{unit}</span>
      </div>
      <div className="mt-0.5 font-mono text-[10px] text-muted">{sub}</div>
    </div>
  );
}
