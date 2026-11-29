'use client';

/**
 * Screen 3 — Exposure Digital Twin
 *
 * Interactive before-and-after comparison of estimated daily inhaled PM2.5 & PM10
 * alongside separate transport carbon emissions (g CO₂e/day), using documented
 * US EPA inhalation rates and Chen & Zhao infiltration factors.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Info,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { GlassCard } from '@/components/GlassCard';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  calculateExposureDigitalTwin,
  type CommuteModeId,
  type ExerciseMode,
  type FamilyMemberRole,
  type MaskGrade,
  type TwinScenarioInput,
} from '@/lib/exposure/digital-twin';
import { useHawaIQ } from '@/lib/hawaiq-context';

export function ExposureTwinScreen() {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  const [profile, setProfile] = useState<FamilyMemberRole>('adult');

  // Cleanest daylight hour for the active city
  const cleanestHour = useMemo(() => {
    let bestH = 14;
    let minPm = Infinity;
    for (let h = 6; h <= 18; h++) {
      const pt = selectedCity.hourly[h];
      if (pt && pt.pm25 < minPm) {
        minPm = pt.pm25;
        bestH = h;
      }
    }
    return bestH;
  }, [selectedCity.hourly]);

  // Baseline ("Before") routine controls
  const [baseExHour, setBaseExHour] = useState<number>(7);
  const [baseExDur, setBaseExDur] = useState<number>(1);
  const [baseExMode, setBaseExMode] = useState<ExerciseMode>('outdoor');
  const [baseCommuteHrs, setBaseCommuteHrs] = useState<number>(2);
  const [baseCommuteMode, setBaseCommuteMode] = useState<CommuteModeId>('private-car-open');
  const [baseMask, setBaseMask] = useState<MaskGrade>('none');
  const [baseVent, setBaseVent] = useState<'home-open-windows' | 'home-closed-windows'>('home-open-windows');
  const [baseHepa, setBaseHepa] = useState<boolean>(false);

  // Intervention ("After") routine controls
  const [intExHour, setIntExHour] = useState<number>(cleanestHour);
  const [intExDur, setIntExDur] = useState<number>(1);
  const [intExMode, setIntExMode] = useState<ExerciseMode>(
    selectedCity.aqi > 150 ? 'indoor' : 'outdoor'
  );
  const [intCommuteHrs, setIntCommuteHrs] = useState<number>(2);
  const [intCommuteMode, setIntCommuteMode] = useState<CommuteModeId>('metro-rail');
  const [intMask, setIntMask] = useState<MaskGrade>('kn95-kf94');
  const [intVent, setIntVent] = useState<'home-open-windows' | 'home-closed-windows'>('home-closed-windows');
  const [intHepa, setIntHepa] = useState<boolean>(true);
  const [hepaEffPct, setHepaEffPct] = useState<number>(68);

  useEffect(() => {
    setIntExHour(cleanestHour);
    setIntExMode(selectedCity.aqi > 150 ? 'indoor' : 'outdoor');
  }, [selectedCity.id, cleanestHour, selectedCity.aqi]);

  const scenarioInput: TwinScenarioInput = useMemo(
    () => ({
      profile,
      baseline: {
        outdoorExerciseHour: baseExHour,
        outdoorExerciseDurationHours: baseExDur,
        exerciseMode: baseExMode,
        commuteHoursPerDay: baseCommuteHrs,
        commuteMode: baseCommuteMode,
        commuteMask: baseMask,
        homeVentilation: baseVent,
        homeHepaActive: baseHepa,
      },
      intervention: {
        outdoorExerciseHour: intExHour,
        outdoorExerciseDurationHours: intExDur,
        exerciseMode: intExMode,
        commuteHoursPerDay: intCommuteHrs,
        commuteMode: intCommuteMode,
        commuteMask: intMask,
        homeVentilation: intVent,
        homeHepaActive: intHepa,
        hepaRoomEfficiency: hepaEffPct / 100,
      },
    }),
    [
      profile,
      baseExHour,
      baseExDur,
      baseExMode,
      baseCommuteHrs,
      baseCommuteMode,
      baseMask,
      baseVent,
      baseHepa,
      intExHour,
      intExDur,
      intExMode,
      intCommuteHrs,
      intCommuteMode,
      intMask,
      intVent,
      intHepa,
      hepaEffPct,
    ]
  );

  const result = useMemo(
    () => calculateExposureDigitalTwin(selectedCity, scenarioInput),
    [selectedCity, scenarioInput]
  );

  const resetToRecommended = () => {
    setBaseExHour(7);
    setBaseExDur(1);
    setBaseExMode('outdoor');
    setBaseCommuteHrs(2);
    setBaseCommuteMode('private-car-open');
    setBaseMask('none');
    setBaseVent('home-open-windows');
    setBaseHepa(false);

    setIntExHour(cleanestHour);
    setIntExDur(1);
    setIntExMode(selectedCity.aqi > 150 ? 'indoor' : 'outdoor');
    setIntCommuteHrs(2);
    setIntCommuteMode('metro-rail');
    setIntMask('kn95-kf94');
    setIntVent('home-closed-windows');
    setIntHepa(true);
    setHepaEffPct(68);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-lime">
            <Activity className="h-3.5 w-3.5" />
            <span>Exposure Digital Twin · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Make a few changes to your routine and see what helps
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Compare estimated 24-hour inhaled PM2.5 (µg/day) and transport carbon emissions (g CO₂e/day) separately using documented breathing rates and infiltration factors.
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface2 px-3.5 py-2 text-xs font-semibold text-text hover:border-white/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Who is this simulation for? */}
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface2 p-3">
        <span className="mr-2 text-xs font-semibold text-muted">Person:</span>
        {(Object.keys(FAMILY_PROFILES) as FamilyMemberRole[]).map((r) => {
          const meta = FAMILY_PROFILES[r];
          const active = profile === r;
          return (
            <button
              key={r}
              type="button"
              data-testid={`twin-profile-${r}`}
              onClick={() => setProfile(r)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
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
            PM2.5 inhaled · {result.whoDoseMultipleBefore}× WHO reference ({result.profile.whoReferenceDoseUgPerDay} µg)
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
            PM2.5 inhaled · {result.whoDoseMultipleAfter}× WHO reference ({result.profile.whoReferenceDoseUgPerDay} µg)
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
            Mean exposure: {result.baselineEffectiveMeanPm25} → {result.interventionEffectiveMeanPm25} µg/m³
          </div>
        </GlassCard>

        <GlassCard data-testid="co2-comparison-card" className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-amber">
            Separate Metric: Transport CO₂
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-display text-2xl font-extrabold text-amber">
            <span>{result.baselineCo2GramsPerDay}</span>
            <ArrowRight className="h-4 w-4 text-muted" />
            <span className="text-lime">{result.interventionCo2GramsPerDay}</span>
            <span className="text-xs font-normal text-muted">g CO₂e/day</span>
          </div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            Tracked independently from PM2.5 exposure: zero-tailpipe cycling/walking can still yield high personal PM2.5 inhalation along busy roads.
          </div>
        </GlassCard>
      </div>

      {/* Controls & Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 6 Cols: Before vs After Controls */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          {/* Baseline */}
          <GlassCard className="p-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-xs font-bold uppercase text-rose">
                Current / Baseline
              </span>
              <Sliders className="h-4 w-4 text-rose" />
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label htmlFor="base-exercise-mode" className="mb-1 block font-medium text-muted">
                  Exercise Setting
                </label>
                <select
                  id="base-exercise-mode"
                  data-testid="base-exercise-mode"
                  value={baseExMode}
                  onChange={(e) => setBaseExMode(e.target.value as ExerciseMode)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="outdoor">Outdoor Exercise (Park / Street)</option>
                  <option value="indoor">Indoor Exercise (Home / Gym)</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="base-ex-hour">Exercise Start Hour</label>
                  <span className="font-mono text-rose">{String(baseExHour).padStart(2, '0')}:00</span>
                </div>
                <input
                  id="base-ex-hour"
                  data-testid="base-ex-hour-slider"
                  type="range"
                  min={0}
                  max={23}
                  value={baseExHour}
                  onChange={(e) => setBaseExHour(Number(e.target.value))}
                  className="w-full accent-rose-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="base-ex-dur">Exercise Duration</label>
                  <span className="font-mono text-rose">{baseExDur} h</span>
                </div>
                <input
                  id="base-ex-dur"
                  type="range"
                  min={0}
                  max={3}
                  value={baseExDur}
                  onChange={(e) => setBaseExDur(Number(e.target.value))}
                  className="w-full accent-rose-400"
                />
              </div>

              <div>
                <label htmlFor="base-commute-mode" className="mb-1 block font-medium text-muted">
                  Commute Mode ({baseCommuteHrs}h/day)
                </label>
                <select
                  id="base-commute-mode"
                  data-testid="base-commute-mode"
                  value={baseCommuteMode}
                  onChange={(e) => setBaseCommuteMode(e.target.value as CommuteModeId)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="private-car-open">Private Car — Windows Open (1.05× PM2.5 · 170 g CO₂/km)</option>
                  <option value="transit-open">Open Bus / Auto (1.10× PM2.5 · 68 g CO₂/km)</option>
                  <option value="transit-ac">Private Car — AC Recirculate (0.42× PM2.5 · 185 g CO₂/km)</option>
                  <option value="metro-rail">Enclosed Metro / Rail (0.38× PM2.5 · 28 g CO₂/km)</option>
                  <option value="walk-cycle">Cycling / Walking on Road (1.00× PM2.5 · 0 g CO₂/km)</option>
                </select>
              </div>

              <div>
                <label htmlFor="base-mask" className="mb-1 block font-medium text-muted">
                  Commute Mask
                </label>
                <select
                  id="base-mask"
                  value={baseMask}
                  onChange={(e) => setBaseMask(e.target.value as MaskGrade)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="base-vent" className="mb-1 block font-medium text-muted">
                  Home Windows
                </label>
                <select
                  id="base-vent"
                  value={baseVent}
                  onChange={(e) =>
                    setBaseVent(e.target.value as 'home-open-windows' | 'home-closed-windows')
                  }
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="home-open-windows">Windows Open (0.82×)</option>
                  <option value="home-closed-windows">Windows Closed (0.52×)</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-2.5">
                <span className="font-medium text-text">Indoor HEPA Purifier</span>
                <input
                  type="checkbox"
                  checked={baseHepa}
                  onChange={(e) => setBaseHepa(e.target.checked)}
                  className="h-4 w-4 accent-rose-400"
                />
              </label>
            </div>
          </GlassCard>

          {/* Intervention */}
          <GlassCard className="p-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-xs font-bold uppercase text-lime">
                Adjusted Routine
              </span>
              <CheckCircle2 className="h-4 w-4 text-lime" />
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label htmlFor="int-exercise-mode" className="mb-1 block font-medium text-muted">
                  Exercise Setting
                </label>
                <select
                  id="int-exercise-mode"
                  data-testid="int-exercise-mode"
                  value={intExMode}
                  onChange={(e) => setIntExMode(e.target.value as ExerciseMode)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="indoor">Indoor Exercise (Home / Gym)</option>
                  <option value="outdoor">Outdoor Exercise (Park / Street)</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="int-ex-hour">Exercise Start Hour</label>
                  <span className="font-mono text-lime">{String(intExHour).padStart(2, '0')}:00</span>
                </div>
                <input
                  id="int-ex-hour"
                  data-testid="int-ex-hour-slider"
                  type="range"
                  min={0}
                  max={23}
                  value={intExHour}
                  onChange={(e) => setIntExHour(Number(e.target.value))}
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="int-ex-dur">Exercise Duration</label>
                  <span className="font-mono text-lime">{intExDur} h</span>
                </div>
                <input
                  id="int-ex-dur"
                  type="range"
                  min={0}
                  max={3}
                  value={intExDur}
                  onChange={(e) => setIntExDur(Number(e.target.value))}
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <label htmlFor="int-commute-mode" className="mb-1 block font-medium text-muted">
                  Commute Mode ({intCommuteHrs}h/day)
                </label>
                <select
                  id="int-commute-mode"
                  data-testid="int-commute-mode"
                  value={intCommuteMode}
                  onChange={(e) => setIntCommuteMode(e.target.value as CommuteModeId)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="metro-rail">Enclosed Metro / Rail (0.38× PM2.5 · 28 g CO₂/km)</option>
                  <option value="transit-ac">Private Car — AC Recirculate (0.42× PM2.5 · 185 g CO₂/km)</option>
                  <option value="transit-open">Open Bus / Auto (1.10× PM2.5 · 68 g CO₂/km)</option>
                  <option value="private-car-open">Private Car — Windows Open (1.05× PM2.5 · 170 g CO₂/km)</option>
                  <option value="walk-cycle">Cycling / Walking on Road (1.00× PM2.5 · 0 g CO₂/km)</option>
                </select>
              </div>

              <div>
                <label htmlFor="int-mask" className="mb-1 block font-medium text-muted">
                  Commute Mask
                </label>
                <select
                  id="int-mask"
                  data-testid="int-mask-select"
                  value={intMask}
                  onChange={(e) => setIntMask(e.target.value as MaskGrade)}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="int-vent" className="mb-1 block font-medium text-muted">
                  Home Windows
                </label>
                <select
                  id="int-vent"
                  value={intVent}
                  onChange={(e) =>
                    setIntVent(e.target.value as 'home-open-windows' | 'home-closed-windows')
                  }
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="home-closed-windows">Windows Closed During Peaks (0.52×)</option>
                  <option value="home-open-windows">Windows Open (0.82×)</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-2.5">
                <span className="font-medium text-text">Indoor HEPA Purifier ({hepaEffPct}%)</span>
                <input
                  type="checkbox"
                  data-testid="int-hepa-checkbox"
                  checked={intHepa}
                  onChange={(e) => setIntHepa(e.target.checked)}
                  className="h-4 w-4 accent-teal-400"
                />
              </label>
            </div>
          </GlassCard>
        </div>

        {/* Right 6 Cols: Hourly Chart & Visible Assumptions */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <GlassCard className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  Hourly inhaled PM2.5 comparison (µg/hour)
                </h2>
                <p className="text-xs text-muted">
                  Before vs After across all 24 hours
                </p>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="flex items-center gap-1 text-rose">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose" /> Before
                </span>
                <span className="flex items-center gap-1 text-lime">
                  <span className="h-2.5 w-2.5 rounded-sm bg-lime" /> After
                </span>
              </div>
            </div>

            <div className="mt-4 grid h-44 grid-cols-24 items-end gap-1 pt-4">
              {result.hourly.map((h) => {
                const maxHr = Math.max(
                  ...result.hourly.map((x) => Math.max(x.baselineInhaledUg, x.interventionInhaledUg)),
                  25
                );
                const bPct = Math.max(6, Math.round((h.baselineInhaledUg / maxHr) * 100));
                const aPct = Math.max(4, Math.round((h.interventionInhaledUg / maxHr) * 100));
                return (
                  <div
                    key={h.hour}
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
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
              <span>
                <strong className="text-text">Why exposure ≠ carbon emissions:</strong> Walking or cycling produces 0 g CO₂e, but heavy breathing next to traffic can increase personal PM2.5 inhalation compared with an enclosed metro ({result.interventionCo2GramsPerDay} g CO₂e/day).
              </span>
            </div>
          </GlassCard>

          <GlassCard className="p-5 sm:p-6">
            <div className="flex items-center gap-2 font-display text-base font-bold text-text">
              <BookOpen className="h-4 w-4 text-lime" />
              <span>Model Formula &amp; Documented Assumptions</span>
            </div>
            <div className="mt-3 rounded-xl border border-border bg-[#070f17] p-3 font-mono text-xs text-teal-300">
              Dose_PM2.5 (µg) = Σ [ C_ambient(t) × F_inf(env) × (1 − η_mask) × (1 − η_HEPA) × V_E(profile, activity) × Δt ]
            </div>
            <ul className="mt-3.5 space-y-2 text-xs text-muted">
              {result.assumptions.map((a, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime" />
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
