'use client';

/**
 * Screen 1 — Morning Briefing, Atmospheric Diagnostics & 3D Globe
 *
 * Composes presentation subcomponents with domain calculations delegated to
 * `lib/aqi/epa.ts` so UI presentation remains clean, testable, and accessible.
 */

import Link from 'next/link';
import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  Activity,
  ArrowRight,
  Clock,
  Droplets,
  Home,
  Layers,
  Thermometer,
  Wind,
} from 'lucide-react';
import { CityDirectoryCard } from '@/components/dashboard/CityDirectoryCard';
import { HourlyPm25Histogram } from '@/components/dashboard/HourlyPm25Histogram';
import { MorningBriefingCard } from '@/components/dashboard/MorningBriefingCard';
import { LivingEarth, type RouteArc } from '@/components/planet/LivingEarth';
import {
  buildMorningVerdict,
  findPeakHazardWindow,
  findSafestDaylightWindow,
  getAqiBand,
  smogFromPm25,
  vitalityFromAqi,
  whoPm10Multiple,
  whoPm25Multiple,
} from '@/lib/aqi/epa';
import type { PollutionLayer } from '@/lib/aqi/types';
import { formatLatLon } from '@/lib/experience/geo';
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

  const safestWindow = useMemo(
    () => findSafestDaylightWindow(selectedCity.hourly),
    [selectedCity.hourly]
  );

  const worstHour = useMemo(
    () => findPeakHazardWindow(selectedCity.hourly),
    [selectedCity.hourly]
  );

  const morningVerdict = useMemo(
    () =>
      buildMorningVerdict({
        displayAqi,
        bandLabel: band.label,
        cityName: selectedCity.name,
        safestWindowLabel: safestWindow.label,
        safestWindowPm25: safestWindow.meanPm25,
        worstHourLabel: worstHour.peakLabel,
        worstHourPm25: worstHour.peakPm25,
      }),
    [
      displayAqi,
      band.label,
      selectedCity.name,
      safestWindow.label,
      safestWindow.meanPm25,
      worstHour.peakLabel,
      worstHour.peakPm25,
    ]
  );

  const handleSelectCity = (id: string) => {
    setSelectedCorridorId(null);
    selectCity(id);
    setPulseCount((p) => p + 1);
  };

  const handleLayerKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (currentIndex + delta + LAYER_OPTIONS.length) % LAYER_OPTIONS.length;
    setLayer(LAYER_OPTIONS[nextIdx].id);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <MorningBriefingCard
        selectedCity={selectedCity}
        displayAqi={displayAqi}
        displayPm25={displayPm25}
        whoMultiple={whoMult}
        band={band}
        safestWindowLabel={safestWindow.label}
        safestWindowPm25={safestWindow.meanPm25}
        verdictHeadline={morningVerdict.headline}
        verdictAction={morningVerdict.action}
        apiError={apiError}
        lastUpdated={lastUpdated}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: 3D Living Earth + Clean Control Bar + 24-Hour Trajectory */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-border bg-[#04090e] shadow-elev-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070f17]/95 px-4 py-2.5 text-white">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: band.color }}
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] font-semibold text-slate-300">
                  {hourOffset === null
                    ? `Live map · ${formatLatLon(selectedCity.at)}`
                    : `Diurnal Forecast · ${String(hourOffset).padStart(2, '0')}:00 Local`}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="3D Globe Pollution Layers"
                className="flex flex-wrap gap-1"
              >
                {LAYER_OPTIONS.map((opt, idx) => {
                  const active = layer === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setLayer(opt.id)}
                      onKeyDown={(e) => handleLayerKeyDown(e, idx)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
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

            <div
              data-testid="hawaiq-globe-stage"
              className="relative h-[340px] w-full overflow-hidden sm:h-[460px] lg:h-[500px]"
            >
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

            <div className="border-t border-white/10 bg-[#070f17] px-4 py-3 text-white sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-200">
                    Explore hourly air quality (24h)
                  </span>
                  <button
                    type="button"
                    aria-pressed={hourOffset === null}
                    onClick={() => setHourOffset(null)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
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
                    {hourOffset === null
                      ? 'Real-Time'
                      : `${String(hourOffset).padStart(2, '0')}:00 Local`}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                <span className="mr-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-slate-400">
                  <Layers className="h-3 w-3 text-lime" aria-hidden="true" /> Aerosol corridors:
                </span>
                {corridors.map((c) => {
                  const active = selectedCorridorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCorridorId(active ? null : c.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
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

          <HourlyPm25Histogram
            cityName={selectedCity.name}
            hourly={selectedCity.hourly}
            hourOffset={hourOffset}
            onSelectHour={setHourOffset}
            safestWindowLabel={safestWindow.label}
            worstHourLabel={worstHour.peakLabel}
            worstHourPm25={worstHour.peakPm25}
            mixingHeightMeters={displayPbl}
          />
        </div>

        {/* Right 5 Cols: Pollutant Breakdown + Location Picker */}
        <div className="flex flex-col gap-5 lg:col-span-5">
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
                sub={`${whoPm10Multiple(displayPm10).toFixed(1)}× WHO`}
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

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface2 p-3 text-xs">
              <div className="flex items-center gap-2">
                <Thermometer className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] text-muted">Temp</div>
                  <div className="font-mono font-semibold text-text">
                    {selectedCity.temperatureC}°C
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Wind className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] text-muted">Wind</div>
                  <div className="font-mono font-semibold text-text">{displayWind} km/h</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Droplets className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <div>
                  <div className="text-[10.5px] text-muted">Humidity</div>
                  <div className="font-mono font-semibold text-text">{displayHumidity}%</div>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <div className="text-xs font-semibold text-muted">Explore further</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href="/twin"
                  className="flex items-center justify-between rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                    Compare routine changes
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </Link>
                <Link
                  href="/home-lab"
                  className="flex items-center justify-between rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text transition-colors hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                >
                  <span className="flex items-center gap-2">
                    <Home className="h-3.5 w-3.5 text-amber" aria-hidden="true" />
                    Size indoor filtration
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 font-mono text-[10.5px] text-muted">
              <span>{selectedCity.source.label}</span>
              <a
                href={selectedCity.source.url}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
              >
                Source docs
              </a>
            </div>
          </div>

          <CityDirectoryCard
            cities={cities}
            selectedCityId={selectedCity.id}
            onSelectCity={handleSelectCity}
          />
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
