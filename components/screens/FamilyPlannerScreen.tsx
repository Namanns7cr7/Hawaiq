'use client';

/**
 * Screen 2 — Daily Planner
 *
 * Composes household presets, constraints, member directives, and chronological
 * 24-hour schedule blocks backed by `lib/planner/family-routine-planner.ts`.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Wind,
} from 'lucide-react';
import { HouseholdConstraintsCard } from '@/components/planner/HouseholdConstraintsCard';
import { ScheduleTimelineCard } from '@/components/planner/ScheduleTimelineCard';
import { GlassCard } from '@/components/ui/GlassCard';
import { getAqiBand } from '@/lib/aqi/epa';
import { useHawaIQ } from '@/lib/hawaiq-context';
import {
  buildDeterministicFamilyRoutinePlan,
  type FamilyRoutinePlan,
} from '@/lib/planner/family-routine-planner';

export function FamilyPlannerScreen() {
  const { cities, selectedCity, selectCity, household, updateHousehold, toggleFamilyMember } =
    useHawaIQ();
  const [aiPlanOverride, setAiPlanOverride] = useState<FamilyRoutinePlan | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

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
    setAiNotice(null);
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
    setAiNotice(null);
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
    if (isGeneratingAi) return;
    setIsGeneratingAi(true);
    setAiNotice(null);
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
      if (!res.ok) {
        setAiNotice(`Unable to refresh server summary (HTTP ${res.status}). Showing deterministic schedule.`);
        return;
      }
      const data: unknown = await res.json();
      if (typeof data === 'object' && data !== null && 'plan' in data) {
        const planObj = (data as { plan?: FamilyRoutinePlan }).plan;
        if (planObj) setAiPlanOverride(planObj);
      }
    } catch {
      setAiNotice('Network error reaching planner API. Showing deterministic schedule.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-lime">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Daily Routine Planner · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Plan today around {selectedCity.name}’s air
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Adjust who is in your household, your commute, and your budget. The timeline updates
            using {selectedCity.name}’s 24-hour forecast.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Quick presets:</span>
            <button
              type="button"
              data-testid="preset-delhi-student"
              onClick={applyDelhiStudentPreset}
              className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              Delhi Student (7 AM run · ₹500 budget)
            </button>
            <button
              type="button"
              data-testid="preset-family-kids"
              onClick={applyFamilyWithTwoChildrenPreset}
              className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              Family (2 children + older adult)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="synthesize-gemini-plan-btn"
            aria-busy={isGeneratingAi}
            onClick={() => void handleSynthesizeWithGemini()}
            disabled={isGeneratingAi}
            className="inline-flex items-center gap-2 rounded-xl bg-lime px-4 py-2.5 text-xs font-bold text-[#07150f] transition-opacity hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{isGeneratingAi ? 'Updating plan…' : 'Refresh AI summary'}</span>
          </button>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-semibold text-text hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            <Bot className="h-4 w-4 text-lime" aria-hidden="true" />
            <span>Ask Assistant</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {aiNotice && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          {aiNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <HouseholdConstraintsCard
          cities={cities}
          selectedCityId={selectedCity.id}
          household={household}
          onSelectCity={selectCity}
          onToggleMember={toggleFamilyMember}
          onUpdateHousehold={updateHousehold}
          onInvalidateAiOverride={() => setAiPlanOverride(null)}
        />

        <div className="flex flex-col gap-5 lg:col-span-8">
          <GlassCard className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                Grounded in {selectedCity.source.label} · Budget: ₹{household.monthlyBudgetInr}/mo
              </span>
              <span className="font-mono font-semibold" style={{ color: band.color }}>
                AQI {activePlan.currentAqi} · PM2.5 {activePlan.currentPm25} µg/m³ (
                {activePlan.whoMultiple}× WHO)
              </span>
            </div>

            <h2
              data-testid="planner-headline"
              className="mt-2 font-display text-xl font-extrabold text-text sm:text-2xl"
            >
              {activePlan.summaryHeadline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{activePlan.summaryNarrative}</p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-lime">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cleanest daylight hours</span>
                </div>
                <div className="mt-1 font-display text-lg font-bold text-text">
                  {activePlan.safestDaylightWindow.startLabel} –{' '}
                  {activePlan.safestDaylightWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-muted">
                  PM2.5 {activePlan.safestDaylightWindow.meanPm25} µg/m³ · AQI{' '}
                  {activePlan.safestDaylightWindow.meanAqi}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Peak hours to avoid</span>
                </div>
                <div className="mt-1 font-display text-lg font-bold text-text">
                  {activePlan.peakHazardWindow.startLabel} –{' '}
                  {activePlan.peakHazardWindow.endLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs text-muted">
                  Peak PM2.5 {activePlan.peakHazardWindow.peakPm25} µg/m³ · AQI{' '}
                  {activePlan.peakHazardWindow.peakAqi}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface2 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue">
                  <Wind className="h-3.5 w-3.5" aria-hidden="true" />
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
                      <div className="font-semibold text-text">
                        {dir.maxRecommendedOutdoorMinutes} min
                      </div>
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

          <ScheduleTimelineCard
            cityName={selectedCity.name}
            scheduleBlocks={activePlan.scheduleBlocks}
          />
        </div>
      </div>
    </div>
  );
}
