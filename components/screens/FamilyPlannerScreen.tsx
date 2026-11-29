'use client';

/**
 * Screen 2 — Daily Planner
 *
 * Builds practical, personalized daily schedules grounded in the active city's
 * 24-hour forecast and household constraints, including quick presets for:
 *  - Family with 2 children & older adult
 *  - Delhi student (7 AM run, 9 AM commute, ₹500 budget)
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sparkles,
  Users,
  Wind,
} from 'lucide-react';
import { GlassCard } from '@/components/GlassCard';
import { getAqiBand } from '@/lib/aqi/epa';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  type CommuteModeId,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';
import {
  buildDeterministicFamilyRoutinePlan,
  type FamilyRoutinePlan,
} from '@/lib/planner/family-routine-planner';
import { useHawaIQ, type BudgetBandInr } from '@/lib/hawaiq-context';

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
          monthlyBudgetInr: household.monthlyBudgetInr,
          morningRunHour: household.morningRunHour,
          commuteHour: household.commuteHour,
          childrenCount: household.childrenCount,
        },
      }),
    [selectedCity, household]
  );

  const activePlan =
    aiPlanOverride && aiPlanOverride.cityId === selectedCity.id
      ? aiPlanOverride
      : deterministicPlan;

  const band = getAqiBand(selectedCity.aqi);

  const applyFamilyWithTwoChildrenPreset = () => {
    setAiPlanOverride(null);
    updateHousehold({
      presetName: 'Family (2 children + older adult)',
      members: ['toddler', 'child', 'adult', 'senior'],
      childrenCount: 2,
      schoolRun: true,
      officeCommute: true,
      commuteMode: 'transit-ac',
      outdoorExerciseMinutes: 45,
      morningRunHour: 7,
      commuteHour: 8,
      hasHepaPurifier: true,
      availableMask: 'kn95-kf94',
      monthlyBudgetInr: '15000',
    });
  };

  const applyDelhiStudentPreset = () => {
    setAiPlanOverride(null);
    selectCity('delhi');
    updateHousehold({
      presetName: 'Delhi Student (₹500/mo budget)',
      members: ['adult'],
      childrenCount: 0,
      schoolRun: false,
      officeCommute: true,
      commuteMode: 'transit-open',
      outdoorExerciseMinutes: 45,
      morningRunHour: 7,
      commuteHour: 9,
      hasHepaPurifier: false,
      availableMask: 'n95-fit',
      naturalVentilationPreferred: true,
      monthlyBudgetInr: '500',
    });
  };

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
            monthlyBudgetInr: household.monthlyBudgetInr,
            morningRunHour: household.morningRunHour,
            commuteHour: household.commuteHour,
            childrenCount: household.childrenCount,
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
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-lime">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Daily Routine Planner · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Plan today around {selectedCity.name}’s air
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Adjust who is in your household, your commute, and your budget. The timeline updates using {selectedCity.name}’s 24-hour forecast.
          </p>

          {/* Quick Real-World Presets */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Quick presets:</span>
            <button
              type="button"
              data-testid="preset-delhi-student"
              onClick={applyDelhiStudentPreset}
              className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:border-lime"
            >
              Delhi Student (7 AM run · ₹500 budget)
            </button>
            <button
              type="button"
              data-testid="preset-family-kids"
              onClick={applyFamilyWithTwoChildrenPreset}
              className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:border-lime"
            >
              Family (2 children + older adult)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="synthesize-gemini-plan-btn"
            onClick={() => void handleSynthesizeWithGemini()}
            disabled={isGeneratingAi}
            className="inline-flex items-center gap-2 rounded-xl bg-lime px-4 py-2.5 text-xs font-bold text-[#07150f] transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isGeneratingAi ? 'Updating plan…' : 'Refresh AI summary'}</span>
          </button>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text hover:border-white/25"
          >
            <Bot className="h-4 w-4 text-lime" />
            <span>Ask Assistant</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 4 Cols: Household Profiles & Constraints */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
                <Users className="h-4 w-4 text-lime" />
                <span>Who are we planning for?</span>
              </h2>
              <span className="font-mono text-xs text-muted">
                {household.members.length} selected
              </span>
            </div>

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
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-white/25 bg-white/10 text-text'
                        : 'border-border bg-surface2 text-muted hover:border-white/15 hover:text-text'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-text">
                        {meta.label}{' '}
                        <span className="font-mono text-[10.5px] text-muted">({meta.ageRange})</span>
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-muted">{meta.description}</div>
                    </div>
                    <span
                      className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        active ? 'bg-lime text-[#07150f]' : 'bg-white/10 text-muted'
                      }`}
                    >
                      {active ? 'Active' : 'Add'}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Practical Constraints */}
          <GlassCard className="p-5">
            <h2 className="font-display text-base font-bold text-text">
              Routine &amp; budget constraints
            </h2>
            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label htmlFor="planner-city" className="mb-1 block font-medium text-muted">
                  City
                </label>
                <select
                  id="planner-city"
                  value={selectedCity.id}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    selectCity(e.target.value);
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}, {c.country} — AQI {c.aqi} (PM2.5 {c.pm25} µg/m³)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="planner-budget" className="mb-1 block font-medium text-muted">
                  Monthly air-protection budget
                </label>
                <select
                  id="planner-budget"
                  data-testid="planner-budget-select"
                  value={household.monthlyBudgetInr}
                  onChange={(e) => {
                    const b = e.target.value as BudgetBandInr;
                    setAiPlanOverride(null);
                    updateHousehold({
                      monthlyBudgetInr: b,
                      hasHepaPurifier: b === '15000',
                    });
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="0">₹0 / Free habits only (timing + sealing)</option>
                  <option value="500">₹500 / Student budget (reusable N95 mask + timing)</option>
                  <option value="3500">₹3,500 / DIY box-fan filter + masks</option>
                  <option value="15000">₹15,000+ / Room HEPA purifier + masks</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="planner-run-hour" className="mb-1 block font-medium text-muted">
                    Usual run / walk hour
                  </label>
                  <select
                    id="planner-run-hour"
                    value={household.morningRunHour}
                    onChange={(e) => {
                      setAiPlanOverride(null);
                      updateHousehold({ morningRunHour: Number(e.target.value) });
                    }}
                    className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                  >
                    {[5, 6, 7, 8, 9, 15, 17, 18, 19].map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="planner-commute-hour" className="mb-1 block font-medium text-muted">
                    Morning commute hour
                  </label>
                  <select
                    id="planner-commute-hour"
                    value={household.commuteHour}
                    onChange={(e) => {
                      setAiPlanOverride(null);
                      updateHousehold({ commuteHour: Number(e.target.value) });
                    }}
                    className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                  >
                    {[7, 8, 9, 10, 11].map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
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
                    className="accent-teal-400"
                  />
                  <span className="font-medium text-text">School drop-off</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface2 p-2.5">
                  <input
                    type="checkbox"
                    checked={household.officeCommute}
                    onChange={(e) => {
                      setAiPlanOverride(null);
                      updateHousehold({ officeCommute: e.target.checked });
                    }}
                    className="accent-teal-400"
                  />
                  <span className="font-medium text-text">Work / College</span>
                </label>
              </div>

              <div>
                <label htmlFor="planner-commute-mode" className="mb-1 block font-medium text-muted">
                  Commute mode
                </label>
                <select
                  id="planner-commute-mode"
                  value={household.commuteMode}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({
                      commuteMode: e.target.value as CommuteModeId,
                    });
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="metro-rail">Enclosed Metro / Rail</option>
                  <option value="transit-ac">Car AC Recirculate</option>
                  <option value="transit-open">Open Bus / Auto / Two-Wheeler</option>
                </select>
              </div>

              <div>
                <label htmlFor="planner-mask" className="mb-1 block font-medium text-muted">
                  Mask available
                </label>
                <select
                  id="planner-mask"
                  value={household.availableMask}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({ availableMask: e.target.value as MaskGrade });
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-3">
                <span className="font-medium text-text">HEPA purifier at home</span>
                <input
                  type="checkbox"
                  checked={household.hasHepaPurifier}
                  onChange={(e) => {
                    setAiPlanOverride(null);
                    updateHousehold({ hasHepaPurifier: e.target.checked });
                  }}
                  className="h-4 w-4 accent-teal-400"
                />
              </label>
            </div>
          </GlassCard>
        </div>

        {/* Right 8 Cols: Grounded Daily Plan */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <GlassCard className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                Grounded in {selectedCity.source.label} · Budget: ₹{household.monthlyBudgetInr}/mo
              </span>
              <span className="font-mono font-semibold" style={{ color: band.color }}>
                AQI {activePlan.currentAqi} · PM2.5 {activePlan.currentPm25} µg/m³ ({activePlan.whoMultiple}× WHO)
              </span>
            </div>

            <h2
              data-testid="planner-headline"
              className="mt-2 font-display text-xl font-extrabold text-text sm:text-2xl"
            >
              {activePlan.summaryHeadline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{activePlan.summaryNarrative}</p>

            {/* 3 Key Windows */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-lime">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Cleanest daylight hours</span>
                </div>
                <div className="mt-1 font-display text-lg font-bold text-text">
                  {activePlan.safestDaylightWindow.startLabel} – {activePlan.safestDaylightWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-muted">
                  PM2.5 {activePlan.safestDaylightWindow.meanPm25} µg/m³ · AQI {activePlan.safestDaylightWindow.meanAqi}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Peak hours to avoid</span>
                </div>
                <div className="mt-1 font-display text-lg font-bold text-text">
                  {activePlan.peakHazardWindow.startLabel} – {activePlan.peakHazardWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-muted">
                  Peak PM2.5 {activePlan.peakHazardWindow.peakPm25} µg/m³ · AQI {activePlan.peakHazardWindow.peakAqi}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue">
                  <Wind className="h-3.5 w-3.5" />
                  <span>Window ventilation</span>
                </div>
                <div className="mt-1 font-display text-base font-bold text-text">
                  {activePlan.ventilationWindow.recommended
                    ? `${activePlan.ventilationWindow.durationMinutes} min at ${activePlan.ventilationWindow.windowLabel}`
                    : 'Keep windows closed'}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-muted">
                  {activePlan.ventilationWindow.instruction}
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Guidance for Each Person */}
          <div>
            <h3 className="mb-3 font-display text-lg font-bold text-text">
              Guidance for each person ({activePlan.memberDirectives.length})
            </h3>
            <div
              data-testid="member-directives-grid"
              className="grid grid-cols-1 gap-3.5 md:grid-cols-2"
            >
              {activePlan.memberDirectives.map((dir) => (
                <div
                  key={dir.role}
                  data-testid={`directive-card-${dir.role}`}
                  className="rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-display text-base font-bold text-text">
                        {dir.label}
                      </span>
                      <span className="ml-2 font-mono text-xs text-muted">({dir.ageRange})</span>
                    </div>
                    <span className="rounded-md bg-surface2 px-2 py-0.5 font-mono text-xs font-bold text-lime">
                      Est. −{dir.estimatedReductionPct}% dose
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-text/90">{dir.keyDirective}</p>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface2 p-2.5 font-mono text-[11px]">
                    <div>
                      <div className="text-[10px] text-muted">Best window</div>
                      <div className="font-semibold text-text">{dir.bestOutdoorWindow}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">Outdoor cap</div>
                      <div className="font-semibold text-text">{dir.maxRecommendedOutdoorMinutes} min</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted">Est. PM2.5</div>
                      <div className="font-semibold text-text">
                        {dir.estimatedBaselineDoseUg} → {dir.estimatedPlannedDoseUg} µg
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Chronological 24-Hour Timeline */}
          <GlassCard className="p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold text-text">
              Today’s activity timeline
            </h3>
            <p className="text-xs text-muted">
              Ordered chronologically using {selectedCity.name}’s hourly PM2.5 forecast.
            </p>

            <div className="mt-4 space-y-3" data-testid="schedule-blocks-list">
              {activePlan.scheduleBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className="rounded-xl border border-border bg-surface2 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                      <Clock className="h-3 w-3 text-lime" />
                      {blk.timeWindow}
                    </span>
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
                      style={{
                        backgroundColor: `${blk.forecastBandColor}22`,
                        color: blk.forecastBandColor,
                      }}
                    >
                      AQI {blk.forecastAqi} · PM2.5 {blk.forecastPm25} µg/m³
                    </span>
                    <span className="rounded-md border border-border px-2 py-0.5 text-[11px] font-medium text-muted">
                      {blk.locationAction}
                    </span>
                  </div>
                  <h4 className="mt-2 font-display text-base font-bold text-text">{blk.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{blk.rationale}</p>
                  <div className="mt-2 font-mono text-[11px] text-muted">
                    For: <strong className="text-text">{blk.targetMemberLabels.join(', ')}</strong> · Mask:{' '}
                    <strong className="text-text">{blk.maskRecommendation}</strong>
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
