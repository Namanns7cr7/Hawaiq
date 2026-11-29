'use client';

/**
 * Screen 3 — Exposure Digital Twin
 *
 * Interactive before-and-after comparison of estimated daily inhaled PM2.5 & PM10
 * alongside separate transport carbon emissions (g CO₂e/day).
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Info,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { TwinRoutineFormCard } from '@/components/twin/TwinRoutineFormCard';
import { GlassCard } from '@/components/ui/GlassCard';
import { findCleanestDaylightHour } from '@/lib/aqi/epa';
import {
  FAMILY_PROFILES,
  calculateExposureDigitalTwin,
  type FamilyMemberRole,
  type TwinRoutineConfig,
  type TwinScenarioInput,
} from '@/lib/exposure/digital-twin';
import { useHawaIQ } from '@/lib/hawaiq-context';

const DEFAULT_BASELINE: TwinRoutineConfig = {
  outdoorExerciseHour: 7,
  outdoorExerciseDurationHours: 1,
  exerciseMode: 'outdoor',
  commuteHoursPerDay: 2,
  commuteMode: 'private-car-open',
  commuteMask: 'none',
  homeVentilation: 'home-open-windows',
  homeHepaActive: false,
};

function createDefaultIntervention(cleanestHour: number, aqi: number): TwinRoutineConfig {
  return {
    outdoorExerciseHour: cleanestHour,
    outdoorExerciseDurationHours: 1,
    exerciseMode: aqi > 150 ? 'indoor' : 'outdoor',
    commuteHoursPerDay: 2,
    commuteMode: 'metro-rail',
    commuteMask: 'kn95-kf94',
    homeVentilation: 'home-closed-windows',
    homeHepaActive: true,
    hepaRoomEfficiency: 0.68,
  };
}

export function ExposureTwinScreen() {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  const [profile, setProfile] = useState<FamilyMemberRole>('adult');

  const cleanestHour = useMemo(
    () => findCleanestDaylightHour(selectedCity.hourly),
    [selectedCity.hourly]
  );

  const [baseline, setBaseline] = useState<TwinRoutineConfig>(DEFAULT_BASELINE);
  const [intervention, setIntervention] = useState<TwinRoutineConfig>(() =>
    createDefaultIntervention(cleanestHour, selectedCity.aqi)
  );

  useEffect(() => {
    setIntervention((prev) => ({
      ...prev,
      outdoorExerciseHour: cleanestHour,
      exerciseMode: selectedCity.aqi > 150 ? 'indoor' : 'outdoor',
    }));
  }, [selectedCity.id, cleanestHour, selectedCity.aqi]);

  const scenarioInput: TwinScenarioInput = useMemo(
    () => ({ profile, baseline, intervention }),
    [profile, baseline, intervention]
  );

  const result = useMemo(
    () => calculateExposureDigitalTwin(selectedCity, scenarioInput),
    [selectedCity, scenarioInput]
  );

  const maxHourlyDose = useMemo(
    () =>
      Math.max(
        ...result.hourly.map((x) => Math.max(x.baselineInhaledUg, x.interventionInhaledUg)),
        25
      ),
    [result.hourly]
  );

  const resetToRecommended = () => {
    setBaseline(DEFAULT_BASELINE);
    setIntervention(createDefaultIntervention(cleanestHour, selectedCity.aqi));
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-lime">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exposure Digital Twin · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Make a few changes to your routine and see what helps
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Compare estimated 24-hour inhaled PM2.5 (µg/day) and transport carbon emissions (g
            CO₂e/day) separately using documented breathing rates and infiltration factors.
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <label htmlFor="twin-city-select" className="sr-only">
            Select City
          </label>
          <select
            id="twin-city-select"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="w-full max-w-full rounded-xl border border-border bg-[#0b131b] px-3.5 py-2 text-xs font-semibold text-slate-100 sm:w-auto"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} (PM2.5 {c.pm25} µg/m³)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetToRecommended}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface2 px-3.5 py-2 text-xs font-semibold text-text hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Person Selector */}
      <div
        role="group"
        aria-label="Select household member profile"
        className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface2 p-3"
      >
        <span className="mr-2 text-xs font-semibold text-muted">Person:</span>
        {(Object.keys(FAMILY_PROFILES) as FamilyMemberRole[]).map((r) => {
          const meta = FAMILY_PROFILES[r];
          const active = profile === r;
          return (
            <button
              key={r}
              type="button"
              data-testid={`twin-profile-${r}`}
              aria-pressed={active}
              onClick={() => setProfile(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                active
                  ? 'bg-lime text-[#07150f]'
                  : 'border border-border bg-card text-muted hover:text-text'
              }`}
            >
              {meta.label} ({meta.ageRange})
            </button>
          );
        })}
      </div>

      {/* Headline Comparison Metrics */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-rose">
            Before (Baseline)
          </div>
          <div
            data-testid="twin-baseline-dose"
            className="mt-2 font-display text-3xl font-extrabold text-rose"
          >
            {result.baselineTotalPm25Ug} <span className="text-sm font-medium">µg/day</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            PM2.5 inhaled · {result.whoDoseMultipleBefore}× WHO reference (
            {result.profile.whoReferenceDoseUgPerDay} µg)
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            PM10: {result.baselineTotalPm10Ug} µg/day
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-lime">
            After (Adjusted Routine)
          </div>
          <div
            data-testid="twin-intervention-dose"
            className="mt-2 font-display text-3xl font-extrabold text-lime"
          >
            {result.interventionTotalPm25Ug} <span className="text-sm font-medium">µg/day</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            PM2.5 inhaled · {result.whoDoseMultipleAfter}× WHO reference (
            {result.profile.whoReferenceDoseUgPerDay} µg)
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            PM10: {result.interventionTotalPm10Ug} µg/day
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-blue">
            Estimated PM2.5 Reduction
          </div>
          <div
            data-testid="twin-reduction-pct"
            className="mt-2 font-display text-3xl font-extrabold text-text"
          >
            −{result.reductionPct}%
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            <strong className="text-text">{result.avoidedPm25Ug} µg/day</strong> less inhaled PM2.5
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            Mean exposure: {result.baselineEffectiveMeanPm25} → {result.interventionEffectiveMeanPm25}{' '}
            µg/m³
          </div>
        </GlassCard>

        <GlassCard data-testid="co2-comparison-card" className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-amber">
            Separate Metric: Transport CO₂
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-display text-2xl font-extrabold text-amber">
            <span>{result.baselineCo2GramsPerDay}</span>
            <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
            <span className="text-lime">{result.interventionCo2GramsPerDay}</span>
            <span className="text-xs font-normal text-muted">g CO₂e/day</span>
          </div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            Tracked independently from PM2.5 exposure: zero-tailpipe cycling/walking can still yield
            high personal PM2.5 inhalation along busy roads.
          </div>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          <TwinRoutineFormCard
            variant="baseline"
            config={baseline}
            onChange={(patch) => setBaseline((prev) => ({ ...prev, ...patch }))}
          />
          <TwinRoutineFormCard
            variant="intervention"
            config={intervention}
            onChange={(patch) => setIntervention((prev) => ({ ...prev, ...patch }))}
          />
        </div>

        <div className="flex flex-col gap-5 lg:col-span-6">
          <GlassCard className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  Hourly inhaled PM2.5 comparison (µg/hour)
                </h2>
                <p className="text-xs text-muted">Before vs After across all 24 hours</p>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="flex items-center gap-1 text-rose">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose" aria-hidden="true" /> Before
                </span>
                <span className="flex items-center gap-1 text-lime">
                  <span className="h-2.5 w-2.5 rounded-sm bg-lime" aria-hidden="true" /> After
                </span>
              </div>
            </div>

            <div
              role="list"
              aria-label="24-hour inhaled PM2.5 comparison"
              className="mt-4 grid h-44 grid-cols-24 items-end gap-1 pt-4"
            >
              {result.hourly.map((h) => {
                const bPct = Math.max(6, Math.round((h.baselineInhaledUg / maxHourlyDose) * 100));
                const aPct = Math.max(
                  4,
                  Math.round((h.interventionInhaledUg / maxHourlyDose) * 100)
                );
                return (
                  <div
                    key={h.hour}
                    role="listitem"
                    aria-label={`${h.label}: Before ${h.baselineInhaledUg} µg, After ${h.interventionInhaledUg} µg`}
                    title={`${h.label} — Before: ${h.baselineInhaledUg} µg (${h.baselineContext}) | After: ${h.interventionInhaledUg} µg (${h.interventionContext})`}
                    className="flex h-full flex-col justify-end"
                  >
                    <div className="relative flex h-full w-full items-end gap-px">
                      <div className="w-1/2 rounded-t bg-rose/80" style={{ height: `${bPct}%` }} />
                      <div className="w-1/2 rounded-t bg-lime" style={{ height: `${aPct}%` }} />
                    </div>
                    <span className="mt-1 text-center font-mono text-[9px] text-muted">
                      {h.hour % 3 === 0 ? String(h.hour).padStart(2, '0') : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-surface2 p-3 text-xs text-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
              <span>
                <strong className="text-text">Why exposure ≠ carbon emissions:</strong> Walking or
                cycling produces 0 g CO₂e, but heavy breathing next to traffic can increase personal
                PM2.5 inhalation compared with an enclosed metro ({result.interventionCo2GramsPerDay}{' '}
                g CO₂e/day).
              </span>
            </div>
          </GlassCard>

          <GlassCard className="p-5 sm:p-6">
            <div className="flex items-center gap-2 font-display text-base font-bold text-text">
              <BookOpen className="h-4 w-4 text-lime" aria-hidden="true" />
              <span>Model Formula &amp; Documented Assumptions</span>
            </div>
            <div className="mt-3 rounded-xl border border-border bg-[#070f17] p-3 font-mono text-xs text-teal-300">
              Dose_PM2.5 (µg) = Σ [ C_ambient(t) × F_inf(env) × (1 − η_mask) × (1 − η_HEPA) ×
              V_E(profile, activity) × Δt ]
            </div>
            <ul className="mt-3.5 space-y-2 text-xs text-muted">
              {result.assumptions.map((a, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime" aria-hidden="true" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
