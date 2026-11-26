'use client';

/**
 * Screen 2 — AI Family Routine Planner
 *
 * Generates personalized, profile-adaptive daily plans grounded in the active
 * city's 24-hour pollution trajectory and household practical constraints.
 * Changing family profiles (Toddler, School Child, Working Adult, Senior,
 * Asthmatic, Expectant Mother) dynamically adapts outdoor windows, exertion
 * ceilings, respirator grades, and inhaled PM2.5 reduction estimates.
 */

import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sparkles,
  Users,
  Wind,
} from 'lucide-react';
import { GlassCard } from '@/components/GlassCard';
import { TactileCard } from '@/components/physics';
import { LivingEarth } from '@/components/planet/LivingEarth';
import { getAqiBand, smogFromPm25, vitalityFromAqi } from '@/lib/aqi/epa';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';
import {
  buildDeterministicFamilyRoutinePlan,
  type FamilyRoutinePlan,
} from '@/lib/planner/family-routine-planner';
import { useHawaIQ } from '@/lib/hawaiq-context';

const ALL_ROLES: FamilyMemberRole[] = [
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
];

export function FamilyPlannerScreen() {
  const { cities, selectedCity, selectCity, household, updateHousehold, toggleFamilyMember } =
    useHawaIQ();
  const [aiPlanOverride, setAiPlanOverride] = useState<FamilyRoutinePlan | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const deterministicPlan = useMemo(
    () =>
      buildDeterministicFamilyRoutinePlan(selectedCity, {
        cityId: selectedCity.id,
        members: household.members,
        constraints: {
          schoolRun: household.schoolRun,
          officeCommute: household.officeCommute,
          commuteMode: household.commuteMode,
          outdoorExerciseMinutes: household.outdoorExerciseMinutes,
          hasHepaPurifier: household.hasHepaPurifier,
          availableMask: household.availableMask,
          naturalVentilationPreferred: household.naturalVentilationPreferred,
        },
      }),
    [selectedCity, household]
  );

  const activePlan =
    aiPlanOverride && aiPlanOverride.cityId === selectedCity.id
      ? aiPlanOverride
      : deterministicPlan;

  const band = getAqiBand(selectedCity.aqi);

  const handleSynthesizeWithGemini = async () => {
    setIsGeneratingAi(true);
    try {
      const res = await fetch('/api/planner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cityId: selectedCity.id,
          members: household.members,
          constraints: {
            schoolRun: household.schoolRun,
            officeCommute: household.officeCommute,
            commuteMode: household.commuteMode,
            outdoorExerciseMinutes: household.outdoorExerciseMinutes,
            hasHepaPurifier: household.hasHepaPurifier,
            availableMask: household.availableMask,
            naturalVentilationPreferred: household.naturalVentilationPreferred,
          },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.plan) setAiPlanOverride(data.plan);
      }
    } finally {
      setIsGeneratingAi(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-[26px] border border-border bg-surface p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs font-bold text-lime">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Screen 2 · AI Family Routine Planner</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Personalized Daily Air-Quality Plan — {selectedCity.name}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Adapts hour-by-hour activity windows, commute filtration, and indoor sanctuary timing to each family member’s respiratory physiology and {selectedCity.name}’s 24-hour boundary-layer forecast.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="synthesize-gemini-plan-btn"
            onClick={() => void handleSynthesizeWithGemini()}
            disabled={isGeneratingAi}
            className="inline-flex items-center gap-2 rounded-xl bg-lime px-4 py-2.5 text-xs font-extrabold text-[#06140e] shadow-glow-lime transition-transform hover:-translate-y-0.5 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isGeneratingAi ? 'Synthesizing Grounded Plan…' : 'Refresh Grounded AI Plan'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 4 Columns: Family Profile Roster, Constraints & Compact 3D Planet */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          <GlassCard className="p-5" hoverEffect={false}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
                <Users className="h-4 w-4 text-lime" />
                <span>1. Household Family Profiles</span>
              </h2>
              <span className="font-mono text-xs text-lime">
                {household.members.length} selected
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Toggle family members to see how the daily plan and inhaled dose directives adapt.
            </p>

            <div className="mt-3.5 grid grid-cols-1 gap-2" role="group" aria-label="Family member profiles">
              {ALL_ROLES.map((role) => {
                const meta = FAMILY_PROFILES[role];
                const active = household.members.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    data-testid={`profile-toggle-${role}`}
                    aria-pressed={active}
                    onClick={() => {
                      setAiPlanOverride(null);
                      toggleFamilyMember(role);
                    }}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                      active
                        ? 'border-lime bg-lime/15 text-text'
                        : 'border-border bg-surface2 text-muted hover:border-white/25 hover:text-text'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-text">
                        {meta.label}{' '}
                        <span className="font-mono text-[10.5px] text-muted">({meta.ageRange})</span>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-muted">{meta.description}</div>
                    </div>
                    <span
                      className={`mt-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        active ? 'bg-lime text-[#06140e]' : 'bg-white/10 text-muted'
                      }`}
                    >
                      {active ? 'Active' : 'Add'}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Practical Constraints Controls */}
          <GlassCard className="p-5" hoverEffect={false}>
            <h2 className="font-display text-base font-bold text-text">
              2. Routine &amp; Equipment Constraints
            </h2>
            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label htmlFor="planner-city" className="mb-1 block font-semibold text-muted">
                  Location / City Forecast
                </label>
                <select
                  id="planner-city"
                  value={selectedCity.id}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    selectCity(e.target.value);
                  }}
                  className="w-full rounded-xl border border-border bg-[#091812] px-3 py-2.5 text-xs font-bold text-white"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}, {c.country} — AQI {c.aqi} (PM2.5 {c.pm25} µg/m³)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface2 p-2.5">
                  <input
                    type="checkbox"
                    checked={household.schoolRun}
                    onChange={(e) => {
                      setAiPlanOverride(null);
                      updateHousehold({ schoolRun: e.target.checked });
                    }}
                    className="accent-emerald-400"
                  />
                  <span className="font-semibold text-text">07:30 School Run</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface2 p-2.5">
                  <input
                    type="checkbox"
                    checked={household.officeCommute}
                    onChange={(e) => {
                      setAiPlanOverride(null);
                      updateHousehold({ officeCommute: e.target.checked });
                    }}
                    className="accent-emerald-400"
                  />
                  <span className="font-semibold text-text">08:30 Work Commute</span>
                </label>
              </div>

              <div>
                <label htmlFor="planner-commute-mode" className="mb-1 block font-semibold text-muted">
                  Primary Commute Mode
                </label>
                <select
                  id="planner-commute-mode"
                  value={household.commuteMode}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({
                      commuteMode: e.target.value as 'transit-open' | 'transit-ac',
                    });
                  }}
                  className="w-full rounded-xl border border-border bg-[#091812] px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="transit-ac">Enclosed Metro / Car AC Recirculate (0.42× infiltration)</option>
                  <option value="transit-open">Open Auto / Bus / Two-Wheeler / Walk (1.10× infiltration)</option>
                </select>
              </div>

              <div>
                <label htmlFor="planner-mask" className="mb-1 block font-semibold text-muted">
                  Available Respiratory Mask Grade
                </label>
                <select
                  id="planner-mask"
                  value={household.availableMask}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({ availableMask: e.target.value as MaskGrade });
                  }}
                  className="w-full rounded-xl border border-border bg-[#091812] px-3 py-2 text-xs font-bold text-white"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label} ({Math.round(v.pm25Reduction * 100)}% PM2.5 filtration)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="planner-exercise-mins">Target Outdoor Walk / Exercise</label>
                  <span className="font-mono text-lime">{household.outdoorExerciseMinutes} mins</span>
                </div>
                <input
                  id="planner-exercise-mins"
                  type="range"
                  min={0}
                  max={120}
                  step={15}
                  value={household.outdoorExerciseMinutes}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({ outdoorExerciseMinutes: Number(e.target.value) });
                  }}
                  className="w-full accent-emerald-400"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-3">
                <span className="font-semibold text-text">Bedroom / Living Room HEPA Purifier</span>
                <input
                  type="checkbox"
                  checked={household.hasHepaPurifier}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({ hasHepaPurifier: e.target.checked });
                  }}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
            </div>
          </GlassCard>

          {/* Compact 3D Planet Snapshot */}
          <GlassCard className="p-4 text-center" hoverEffect={false}>
            <div className="flex items-center justify-between text-xs font-bold text-muted">
              <span>{selectedCity.name} Atmospheric State</span>
              <span style={{ color: band.color }}>AQI {selectedCity.aqi}</span>
            </div>
            <div className="mx-auto my-2 h-40 w-40 overflow-hidden rounded-full">
              <LivingEarth
                className="h-full w-full"
                cities={cities}
                selectedCityId={selectedCity.id}
                layer="aqi"
                interactive={false}
                zoomable={false}
                vitality={vitalityFromAqi(selectedCity.aqi)}
                smog={smogFromPm25(selectedCity.pm25)}
                background="#050e0b"
              />
            </div>
            <p className="text-[11px] text-muted">
              Safest daylight trough: <strong className="text-lime">{activePlan.safestDaylightWindow.startLabel}–{activePlan.safestDaylightWindow.endLabel}</strong> ({activePlan.safestDaylightWindow.meanPm25} µg/m³)
            </p>
          </GlassCard>
        </div>

        {/* Right 8 Columns: Grounded Plan Output, Member Directives & 6 Hour-by-Hour Blocks */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Executive Plan Summary Card */}
          <GlassCard className="p-6" hoverEffect={false}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-bold text-lime">
                Engine: {activePlan.modelEngine} · Grounded in {selectedCity.source.label}
              </span>
              <span className="font-mono text-xs text-muted">
                PM2.5 {activePlan.currentPm25} µg/m³ ({activePlan.whoMultiple}× WHO 24h)
              </span>
            </div>

            <h2
              data-testid="planner-headline"
              className="mt-3 font-display text-xl font-extrabold text-text sm:text-2xl"
            >
              {activePlan.summaryHeadline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{activePlan.summaryNarrative}</p>

            {/* Safest Window vs Peak Hazard Window vs Ventilation Protocol */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-lime">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Safest Outdoor Window</span>
                </div>
                <div className="mt-1 font-display text-xl font-extrabold text-text">
                  {activePlan.safestDaylightWindow.startLabel} – {activePlan.safestDaylightWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-emerald-300">
                  PM2.5 {activePlan.safestDaylightWindow.meanPm25} µg/m³ · AQI {activePlan.safestDaylightWindow.meanAqi}
                </div>
              </div>

              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-rose">
                  <ShieldAlert className="h-4 w-4" />
                  <span>Inversion Peak to Avoid</span>
                </div>
                <div className="mt-1 font-display text-xl font-extrabold text-text">
                  {activePlan.peakHazardWindow.startLabel} – {activePlan.peakHazardWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-rose-300">
                  Peak PM2.5 {activePlan.peakHazardWindow.peakPm25} µg/m³ · AQI {activePlan.peakHazardWindow.peakAqi}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-teal">
                  <Wind className="h-4 w-4" />
                  <span>Window Ventilation</span>
                </div>
                <div className="mt-1 font-display text-base font-extrabold text-text">
                  {activePlan.ventilationWindow.recommended
                    ? `${activePlan.ventilationWindow.durationMinutes} min at ${activePlan.ventilationWindow.windowLabel}`
                    : 'Keep Sealed Today'}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-muted">
                  {activePlan.ventilationWindow.instruction}
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Per-Member Personalized Directives */}
          <div>
            <h3 className="mb-3 font-display text-lg font-bold text-text">
              Per-Member Respiratory Directives ({activePlan.memberDirectives.length} Active Profiles)
            </h3>
            <div
              data-testid="member-directives-grid"
              className="grid grid-cols-1 gap-3.5 md:grid-cols-2"
            >
              {activePlan.memberDirectives.map((dir) => (
                <TactileCard
                  key={dir.role}
                  data-testid={`directive-card-${dir.role}`}
                  className="rounded-2xl border border-border bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-display text-base font-extrabold text-text">
                        {dir.label}
                      </span>
                      <span className="ml-2 font-mono text-xs text-muted">({dir.ageRange})</span>
                    </div>
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-extrabold text-lime">
                      −{dir.estimatedReductionPct}% Dose
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-text/90">{dir.keyDirective}</p>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface2 p-2.5 font-mono text-[11px]">
                    <div>
                      <div className="text-[10px] text-muted">Best Window</div>
                      <div className="font-bold text-lime">{dir.bestOutdoorWindow}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">Max Outdoor</div>
                      <div className="font-bold text-text">{dir.maxRecommendedOutdoorMinutes} mins</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">Inhaled PM2.5</div>
                      <div className="font-bold text-text">
                        {dir.estimatedBaselineDoseUg} → {dir.estimatedPlannedDoseUg} µg
                      </div>
                    </div>
                  </div>
                </TactileCard>
              ))}
            </div>
          </div>

          {/* 6 Hour-by-Hour Grounded Schedule Blocks */}
          <GlassCard className="p-5 sm:p-6" hoverEffect={false}>
            <h3 className="font-display text-lg font-bold text-text">
              24-Hour Grounded Household Timeline
            </h3>
            <p className="text-xs text-muted">
              Every time block is computed directly from {selectedCity.name}’s hourly PM2.5 and planetary boundary-layer forecast.
            </p>

            <div className="mt-4 space-y-3" data-testid="schedule-blocks-list">
              {activePlan.scheduleBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface2 p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                        <Clock className="h-3 w-3 text-lime" />
                        {blk.timeWindow}
                      </span>
                      <span
                        className="rounded-lg px-2 py-0.5 font-mono text-xs font-bold"
                        style={{
                          backgroundColor: `${blk.forecastBandColor}22`,
                          color: blk.forecastBandColor,
                        }}
                      >
                        AQI {blk.forecastAqi} · PM2.5 {blk.forecastPm25} µg/m³
                      </span>
                      <span className="rounded-lg border border-border px-2 py-0.5 font-mono text-[11px] font-semibold text-teal">
                        {blk.locationAction}
                      </span>
                    </div>
                    <h4 className="font-display text-base font-bold text-text">{blk.title}</h4>
                    <p className="text-xs leading-relaxed text-muted">{blk.rationale}</p>
                    <div className="pt-1 font-mono text-[11px] text-muted">
                      Applies to: <strong className="text-text">{blk.targetMemberLabels.join(', ')}</strong> · Mask:{' '}
                      <strong className="text-lime">{blk.maskRecommendation}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
