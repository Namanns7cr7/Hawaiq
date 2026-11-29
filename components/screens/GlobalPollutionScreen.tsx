'use client';

/**
 * Screen 1 — Morning Briefing, Atmospheric Diagnostics & 3D Globe
 *
 * Designed around a 5-second 7 AM human check-in:
 *  1. How bad is the air around me? (Location, AQI, PM2.5, data freshness)
 *  2. What does that mean for my day? (Plain-English health impact)
 *  3. What should I do differently? (Cleanest window vs peak to avoid)
 *  4. What is the single most important action right now? (Priority callout + direct workflow links)
 *
 * The Carbonexo-derived 3D WebGL Living Earth sits cleanly framed beside the
 * briefing without overlapping floating clutter.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarClock,
  Clock,
  Droplets,
  Home,
  Layers,
  Search,
  Thermometer,
  Wind,
} from 'lucide-react';
import { LivingEarth, type RouteArc } from '@/components/planet/LivingEarth';
import { getAqiBand, smogFromPm25, vitalityFromAqi, whoPm25Multiple } from '@/lib/aqi/epa';
import type { PollutionLayer } from '@/lib/aqi/types';
import { useHawaIQ } from '@/lib/hawaiq-context';

const LAYER_OPTIONS: { id: PollutionLayer; label: string }[] = [
  { id: 'aqi', label: 'US EPA AQI' },
  { id: 'pm25', label: 'Fine PM2.5' },
  { id: 'pm10', label: 'Coarse PM10' },
  { id: 'smog', label: 'Smog & Haze' },
];

export function GlobalPollutionScreen() {
  const { cities, corridors, selectedCity, selectCity, apiError, lastUpdated } = useHawaIQ();
  const [layer, setLayer] = useState<PollutionLayer>('aqi');
  const [hourOffset, setHourOffset] = useState<number | null>(null);
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [citySearch, setCitySearch] = useState<string>('');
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
    const query = citySearch.trim().toLowerCase();
    const list = cities.filter((c) => {
      if (regionFilter !== 'ALL' && c.region !== regionFilter) return false;
      if (query && !c.name.toLowerCase().includes(query) && !c.country.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
    if (sortBy === 'high') list.sort((a, b) => b.aqi - a.aqi);
    if (sortBy === 'low') list.sort((a, b) => a.aqi - b.aqi);
    if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [cities, regionFilter, citySearch, sortBy]);

  const safestWindow = useMemo(() => {
    let bestStart = 14;
    let bestScore = Infinity;
    for (let h = 6; h <= 17; h++) {
      const p1 = selectedCity.hourly[h];
      const p2 = selectedCity.hourly[h + 1];
      if (!p1 || !p2) continue;
      const mean = (p1.pm25 + p2.pm25) / 2;
      if (mean < bestScore) {
        bestScore = mean;
        bestStart = h;
      }
    }
    const p1 = selectedCity.hourly[bestStart] ?? selectedCity.hourly[14];
    const p2 = selectedCity.hourly[bestStart + 1] ?? p1;
    return {
      label: `${String(bestStart).padStart(2, '0')}:00–${String(bestStart + 2).padStart(2, '0')}:00`,
      pm25: Number(((p1.pm25 + p2.pm25) / 2).toFixed(1)),
    };
  }, [selectedCity.hourly]);

  const worstHour = useMemo(() => {
    return [...selectedCity.hourly].sort((a, b) => b.pm25 - a.pm25)[0] ?? selectedCity.hourly[8];
  }, [selectedCity.hourly]);

  const morningVerdict = useMemo(() => {
    if (displayAqi <= 50) {
      return {
        headline: 'The air is clean today. Great conditions for normal outdoor plans.',
        action: `Open windows for fresh air and enjoy outdoor walks freely around ${selectedCity.name}.`,
      };
    }
    if (displayAqi <= 100) {
      return {
        headline: 'Air quality is moderate today. Most routines are fine with minor timing care.',
        action: `Prefer ${safestWindow.label} (${safestWindow.pm25} µg/m³) for longer runs or children's outdoor sports.`,
      };
    }
    if (displayAqi <= 150) {
      return {
        headline: 'Sensitive groups should take care today. Here is how to adjust your routine.',
        action: `Move vigorous outdoor exercise to ${safestWindow.label} (${safestWindow.pm25} µg/m³) and keep street-facing windows shut at peak hours.`,
      };
    }
    return {
      headline: `The air is ${band.label.toLowerCase()} today. Plan outdoor exposure carefully.`,
      action: `Move workouts indoors, wear a fitted KN95/N95 mask for commutes, and avoid ${worstHour.label} (${worstHour.pm25} µg/m³ peak).`,
    };
  }, [displayAqi, band.label, selectedCity.name, safestWindow.label, safestWindow.pm25, worstHour.label, worstHour.pm25]);

  const handleSelectCity = (id: string) => {
    setSelectedCorridorId(null);
    selectCity(id);
    setPulseCount((p) => p + 1);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* 5-Second 7 AM Briefing Strip */}
      <section
        aria-label="Today's Air Quality Summary"
        className="mb-6 rounded-2xl border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
              <span className="font-mono uppercase tracking-wider text-text">
                {selectedCity.name}, {selectedCity.country}
              </span>
              <span aria-hidden="true">·</span>
              <span data-testid="briefing-freshness">
                {apiError
                  ? 'Offline fallback (calibrated baseline)'
                  : selectedCity.source.isLive
                    ? `Live data (${lastUpdated ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'})`
                    : 'Calibrated diurnal baseline'}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
                {selectedCity.name}, {selectedCity.country}
              </h1>
              <span
                data-testid="active-city-aqi-badge"
                className="rounded-lg px-2.5 py-1 font-mono text-xs font-bold"
                style={{
                  backgroundColor: band.bgSoft,
                  color: band.color,
                  border: `1px solid ${band.borderColor}`,
                }}
              >
                AQI {displayAqi} · {band.shortLabel}
              </span>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-text/90">
              {morningVerdict.headline}{' '}
              <span className="text-muted">
                PM2.5 is {displayPm25} µg/m³ ({whoMult}× WHO 24-hour guideline).
              </span>
            </p>
          </div>

          {/* Right side of briefing: Priority action + best window + clear entry CTA */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface2 p-4 lg:w-[460px]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-text">Most important step right now</span>
              <span className="font-mono text-[11px] text-lime">
                Cleanest window: {safestWindow.label} ({safestWindow.pm25} µg/m³)
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted">{morningVerdict.action}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/planner"
                className="inline-flex items-center gap-1.5 rounded-lg bg-lime px-3.5 py-2 text-xs font-bold text-[#07150f] transition-opacity hover:opacity-90"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Build today’s plan</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/assistant"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:border-white/25"
              >
                <Bot className="h-3.5 w-3.5 text-lime" />
                <span>Ask a question</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Clean 3D Earth Stage (Left 7 cols) + City Diagnostics & Explorer (Right 5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: 3D Living Earth + Clean Control Bar + 24-Hour Trajectory */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-border bg-[#04090e] shadow-elev-3">
            {/* Compact Top Toolbar inside Globe Frame (Desktop only overlay; stacks cleanly above on narrow screens) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070f17]/95 px-4 py-2.5 text-white">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: band.color }}
                />
                <span className="font-mono text-[11px] font-semibold text-slate-300">
                  {hourOffset === null
                    ? `Live map · ${selectedCity.at.lat.toFixed(1)}°N, ${selectedCity.at.lon.toFixed(1)}°E`
                    : `Diurnal Forecast · ${String(hourOffset).padStart(2, '0')}:00 Local`}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="3D Globe Pollution Layers"
                className="flex flex-wrap gap-1"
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
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-white/15 text-white border border-white/20'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Uncluttered 3D WebGL Living Earth */}
            <div data-testid="hawaiq-globe-stage" className="relative h-[340px] w-full overflow-hidden sm:h-[460px] lg:h-[500px]">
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
                background="#04090e"
                label={`3D Living Earth centered on ${selectedCity.name} showing ${layer.toUpperCase()} pollution overlay. Current AQI is ${displayAqi}, PM2.5 is ${displayPm25} micrograms per cubic meter.`}
              />
            </div>

            {/* Time Scrubber & Regional Plume Bar */}
            <div className="border-t border-white/10 bg-[#070f17] px-4 py-3 text-white sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-lime" />
                  <span className="text-xs font-semibold text-slate-200">
                    Explore hourly air quality (24h)
                  </span>
                  <button
                    type="button"
                    onClick={() => setHourOffset(null)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                      hourOffset === null
                        ? 'bg-lime text-[#07150f]'
                        : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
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
                    className="h-1.5 w-40 cursor-pointer accent-teal-400 sm:w-52"
                  />
                  <span className="w-24 text-right font-mono text-xs font-semibold text-teal-300">
                    {hourOffset === null ? 'Real-Time' : `${String(hourOffset).padStart(2, '0')}:00 Local`}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                <span className="mr-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                  <Layers className="h-3 w-3 text-lime" /> Aerosol corridors:
                </span>
                {corridors.map((c) => {
                  const active = selectedCorridorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCorridorId(active ? null : c.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-white text-[#070f17] font-semibold'
                          : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
              {activeCorridor && (
                <p className="mt-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">
                  <strong className="text-white">{activeCorridor.name}:</strong>{' '}
                  {activeCorridor.description} Dominant aerosol:{' '}
                  <span className="font-mono text-teal-300">{activeCorridor.dominantAerosol}</span>.
                </p>
              )}
            </div>
          </div>

          {/* 24-Hour Hourly Profile */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  Today’s hourly PM2.5 curve — {selectedCity.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Click any bar to preview that hour on the globe. Best window:{' '}
                  <strong className="text-text">{safestWindow.label}</strong> · Highest hour:{' '}
                  <strong className="text-text">{worstHour.label} ({worstHour.pm25} µg/m³)</strong>
                </p>
              </div>
              <span className="rounded-md border border-border bg-surface2 px-2.5 py-1 font-mono text-[11px] text-muted">
                Mixing height: {displayPbl}m
              </span>
            </div>

            <div
              className="mt-4 grid h-28 grid-cols-24 items-end gap-1 pt-2"
              role="list"
              aria-label="24-hour PM2.5 profile"
            >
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
                    className={`group relative flex h-full flex-col justify-end rounded-t transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                      isSelected ? 'ring-1 ring-white' : ''
                    }`}
                  >
                    <div
                      className="w-full rounded-t transition-all"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: ptBand.color,
                        opacity: isSelected ? 1 : 0.72,
                      }}
                    />
                    <span className="mt-1 text-center font-mono text-[9px] text-muted">
                      {pt.hour % 3 === 0 ? String(pt.hour).padStart(2, '0') : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Pollutant Breakdown + Location Picker */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Pollutant Readings & Action Links */}
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-text">
                  Air Quality Breakdown
                </h2>
                <p className="mt-0.5 text-xs text-muted">{selectedCity.source.stationNote}</p>
              </div>
              <div className="text-right">
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  Dominant
                </span>
                <div className="font-mono text-sm font-bold text-text">
                  {selectedCity.dominantPollutant}
                </div>
              </div>
            </div>

            {/* Clean 2x2 / 4-col Pollutant Grid */}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              <PollutantTile
                label="PM2.5"
                value={`${displayPm25}`}
                unit="µg/m³"
                sub={`${whoMult}× WHO`}
                highlight={displayPm25 > 35.4 ? '#f87171' : '#2dd4bf'}
              />
              <PollutantTile
                label="PM10"
                value={`${displayPm10}`}
                unit="µg/m³"
                sub={`${(displayPm10 / 45).toFixed(1)}× WHO`}
                highlight={displayPm10 > 154 ? '#fb923c' : '#60a5fa'}
              />
              <PollutantTile
                label="NO₂"
                value={`${displayNo2}`}
                unit="µg/m³"
                sub="Traffic"
                highlight="#94a3b8"
              />
              <PollutantTile
                label="O₃"
                value={`${displayO3}`}
                unit="µg/m³"
                sub="Ozone"
                highlight="#fbbf24"
              />
            </div>

            {/* Weather Context */}
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface2 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Thermometer className="h-3.5 w-3.5 text-muted" />
                <div>
                  <div className="text-[10.5px] text-muted">Temp</div>
                  <div className="font-mono font-semibold text-text">{selectedCity.temperatureC}°C</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Wind className="h-3.5 w-3.5 text-muted" />
                <div>
                  <div className="text-[10.5px] text-muted">Wind</div>
                  <div className="font-mono font-semibold text-text">{displayWind} km/h</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Droplets className="h-3.5 w-3.5 text-muted" />
                <div>
                  <div className="text-[10.5px] text-muted">Humidity</div>
                  <div className="font-mono font-semibold text-text">{displayHumidity}%</div>
                </div>
              </div>
            </div>

            {/* Direct Paths to Tools */}
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <div className="text-xs font-semibold text-muted">Explore further</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href="/twin"
                  className="flex items-center justify-between rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text transition-colors hover:border-white/20"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-lime" />
                    Compare routine changes
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                </Link>
                <Link
                  href="/home-lab"
                  className="flex items-center justify-between rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text transition-colors hover:border-white/20"
                >
                  <span className="flex items-center gap-2">
                    <Home className="h-3.5 w-3.5 text-amber" />
                    Size indoor filtration
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                </Link>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 font-mono text-[10.5px] text-muted">
              <span>{selectedCity.source.label}</span>
              <a
                href={selectedCity.source.url}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-text"
              >
                Source docs
              </a>
            </div>
          </div>

          {/* Global City Search & Monitoring List */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  Choose a location ({filteredCities.length} cities)
                </h2>
                <p className="text-xs text-muted">
                  Click any city to focus the globe and update your briefing
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <label htmlFor="city-search-input" className="sr-only">
                  Search cities
                </label>
                <input
                  id="city-search-input"
                  data-testid="city-search-input"
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="Search city or country…"
                  className="w-full rounded-lg border border-border bg-surface2 py-1.5 pl-8 pr-3 text-xs text-text placeholder:text-muted focus-visible:border-lime focus-visible:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="region-filter" className="sr-only">
                  Filter by region
                </label>
                <select
                  id="region-filter"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="rounded-lg border border-border bg-[#0b131b] px-2 py-1.5 text-xs font-medium text-slate-200"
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
                  className="rounded-lg border border-border bg-[#0b131b] px-2 py-1.5 text-xs font-medium text-slate-200"
                >
                  <option value="high">Highest AQI</option>
                  <option value="low">Cleanest</option>
                  <option value="name">A–Z</option>
                </select>
              </div>
            </div>

            <ul
              data-testid="global-city-list"
              className="cx-scroll mt-3 max-h-[260px] space-y-1 overflow-y-auto pr-1"
              aria-label="Global Cities Air Quality List"
            >
              {filteredCities.length === 0 ? (
                <li className="rounded-xl border border-border bg-surface2 px-3 py-4 text-center text-xs text-muted">
                  No matching city found in the 28-city monitoring mesh.
                </li>
              ) : (
                filteredCities.map((c) => {
                  const cBand = getAqiBand(c.aqi);
                  const isSelected = c.id === selectedCity.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        data-testid={`city-row-${c.id}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectCity(c.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border border-white/25 bg-white/10'
                            : 'border border-transparent bg-surface2 hover:border-border hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-text">
                              {c.name}, {c.country}
                            </span>
                            <span className="font-mono text-[10px] text-muted">{c.region}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-muted">
                            PM2.5 {c.pm25} µg/m³ · PM10 {c.pm10} µg/m³
                          </div>
                        </div>
                        <span
                          className="shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold"
                          style={{ backgroundColor: cBand.bgSoft, color: cBand.color }}
                        >
                          AQI {c.aqi}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      </div>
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
    <div className="rounded-xl border border-border bg-surface2 p-3">
      <div className="text-[11px] font-medium text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="font-display text-xl font-bold" style={{ color: highlight }}>
          {value}
        </span>
        <span className="font-mono text-[10px] text-muted">{unit}</span>
      </div>
      <div className="mt-0.5 font-mono text-[10px] text-muted">{sub}</div>
    </div>
  );
}
