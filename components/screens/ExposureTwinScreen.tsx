'use client';

/**
 * Screen 3 — Exposure Digital Twin
 *
 * Interactive Before (Baseline Routine) vs After (HawaIQ Intervention Routine)
 * respiratory dosimetry simulator.
 * Uses deterministic equations from `lib/exposure/digital-twin.ts` and US EPA
 * Exposure Factors Handbook Chapter 6 inhalation rates.
 */

import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { GlassCard } from '@/components/GlassCard';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  calculateExposureDigitalTwin,
  type FamilyMemberRole,
  type MaskGrade,
  type TwinScenarioInput,
} from '@/lib/exposure/digital-twin';
import { useHawaIQ } from '@/lib/hawaiq-context';

export function ExposureTwinScreen() {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  const [profile, setProfile] = useState<FamilyMemberRole>('adult');

  // Baseline ("Before") routine controls
  const [baseExHour, setBaseExHour] = useState<number>(7);
  const [baseExDur, setBaseExDur] = useState<number>(1);
  const [baseCommuteHrs, setBaseCommuteHrs] = useState<number>(2);
  const [baseCommuteMode, setBaseCommuteMode] = useState<'transit-open' | 'transit-ac'>('transit-open');
  const [baseMask, setBaseMask] = useState<MaskGrade>('none');
  const [baseVent, setBaseVent] = useState<'home-open-windows' | 'home-closed-windows'>('home-open-windows');
  const [baseHepa, setBaseHepa] = useState<boolean>(false);

  // Intervention ("After") routine controls
  const [intExHour, setIntExHour] = useState<number>(15);
  const [intExDur, setIntExDur] = useState<number>(1);
  const [intCommuteHrs, setIntCommuteHrs] = useState<number>(2);
  const [intCommuteMode, setIntCommuteMode] = useState<'transit-open' | 'transit-ac'>('transit-ac');
  const [intMask, setIntMask] = useState<MaskGrade>('kn95-kf94');
  const [intVent, setIntVent] = useState<'home-open-windows' | 'home-closed-windows'>('home-closed-windows');
  const [intHepa, setIntHepa] = useState<boolean>(true);
  const [hepaEffPct, setHepaEffPct] = useState<number>(68);

  const scenarioInput: TwinScenarioInput = useMemo(
    () => ({
      profile,
      baseline: {
        outdoorExerciseHour: baseExHour,
        outdoorExerciseDurationHours: baseExDur,
        commuteHoursPerDay: baseCommuteHrs,
        commuteMode: baseCommuteMode,
        commuteMask: baseMask,
        homeVentilation: baseVent,
        homeHepaActive: baseHepa,
      },
      intervention: {
        outdoorExerciseHour: intExHour,
        outdoorExerciseDurationHours: intExDur,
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
      baseCommuteHrs,
      baseCommuteMode,
      baseMask,
      baseVent,
      baseHepa,
      intExHour,
      intExDur,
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
    setBaseCommuteHrs(2);
    setBaseCommuteMode('transit-open');
    setBaseMask('none');
    setBaseVent('home-open-windows');
    setBaseHepa(false);

    setIntExHour(15);
    setIntExDur(1);
    setIntCommuteHrs(2);
    setIntCommuteMode('transit-ac');
    setIntMask('kn95-kf94');
    setIntVent('home-closed-windows');
    setIntHepa(true);
    setHepaEffPct(68);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-[26px] border border-border bg-surface p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 font-mono text-xs font-bold text-teal">
            <Activity className="h-3.5 w-3.5" />
            <span>Screen 3 · Exposure Digital Twin (Deterministic Respiratory Dosimetry)</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Before &amp; After Particulate Dose Simulator — {selectedCity.name}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Compare cumulative 24-hour inhaled PM2.5 and PM10 mass (µg/day) between an unmitigated routine and a HawaIQ-optimized routine using documented US EPA inhalation rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="twin-city-select" className="sr-only">
            Select City
          </label>
          <select
            id="twin-city-select"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="rounded-xl border border-border bg-[#091812] px-3.5 py-2.5 text-xs font-bold text-white"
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface2 px-3.5 py-2.5 text-xs font-bold text-text hover:border-lime"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Preset</span>
          </button>
        </div>
      </div>

      {/* Family Member Physiological Profile Bar */}
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface2 p-3">
        <span className="mr-2 font-mono text-xs font-bold uppercase tracking-wider text-muted">
          Physiological Subject:
        </span>
        {(Object.keys(FAMILY_PROFILES) as FamilyMemberRole[]).map((r) => {
          const meta = FAMILY_PROFILES[r];
          const active = profile === r;
          return (
            <button
              key={r}
              type="button"
              data-testid={`twin-profile-${r}`}
              onClick={() => setProfile(r)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                active
                  ? 'bg-lime text-[#06140e] shadow-glow-lime'
                  : 'border border-border bg-surface text-muted hover:text-text'
              }`}
            >
              {meta.label} ({meta.ageRange})
            </button>
          );
        })}
      </div>

      {/* Top 4 Headline Dosimetry Comparison KPI Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-rose">
            Before (Baseline Routine)
          </div>
          <div
            data-testid="twin-baseline-dose"
            className="mt-2 font-display text-3xl font-extrabold text-rose"
          >
            {result.baselineTotalPm25Ug} <span className="text-base font-semibold">µg/day</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            Inhaled PM2.5 · {result.whoDoseMultipleBefore}× WHO reference dose ({result.profile.whoReferenceDoseUgPerDay} µg)
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            PM10: {result.baselineTotalPm10Ug} µg/day · Peak hr: {result.baselinePeakHourlyUg} µg
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-lime">
            After (HawaIQ Intervention)
          </div>
          <div
            data-testid="twin-intervention-dose"
            className="mt-2 font-display text-3xl font-extrabold text-lime"
          >
            {result.interventionTotalPm25Ug} <span className="text-base font-semibold">µg/day</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            Inhaled PM2.5 · {result.whoDoseMultipleAfter}× WHO reference dose ({result.profile.whoReferenceDoseUgPerDay} µg)
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            PM10: {result.interventionTotalPm10Ug} µg/day · Peak hr: {result.interventionPeakHourlyUg} µg
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-teal">
            Deterministic Dose Avoided
          </div>
          <div
            data-testid="twin-reduction-pct"
            className="mt-2 font-display text-3xl font-extrabold text-teal"
          >
            −{result.reductionPct}%
          </div>
          <div className="mt-1 font-mono text-xs text-text">
            <strong>{result.avoidedPm25Ug} µg/day</strong> PM2.5 prevented from reaching lungs
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted">
            Effective mean PM2.5: {result.baselineEffectiveMeanPm25} → {result.interventionEffectiveMeanPm25} µg/m³
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-amber">
            Mass-Exposure Reference
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-display text-2xl font-extrabold text-amber">
            <span>{result.baselineCigaretteEquivalent}</span>
            <ArrowRight className="h-4 w-4 text-muted" />
            <span className="text-lime">{result.interventionCigaretteEquivalent}</span>
            <span className="text-xs font-normal text-muted">cig. eq/day</span>
          </div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            Berkeley Earth 22 µg/m³ mass-equivalence heuristic (illustrative mass comparison only, not a clinical metric).
          </div>
        </GlassCard>
      </div>

      {/* Main Studio Grid: Side-by-Side Before & After Parameter Controls + 24h Dosimetry Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 6 Cols: Baseline vs Intervention Controls */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          {/* Baseline ("Before") Column */}
          <GlassCard className="border-rose-500/30 p-5" hoverEffect={false}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-extrabold uppercase text-rose">
                Baseline Routine (Before)
              </span>
              <Sliders className="h-4 w-4 text-rose" />
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="base-ex-hour">Outdoor Walk / Exercise Start</label>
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
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="base-ex-dur">Outdoor Exercise Duration</label>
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
                <label htmlFor="base-commute-mode" className="mb-1 block font-semibold text-muted">
                  Commute Microenvironment ({baseCommuteHrs}h/day)
                </label>
                <select
                  id="base-commute-mode"
                  value={baseCommuteMode}
                  onChange={(e) =>
                    setBaseCommuteMode(e.target.value as 'transit-open' | 'transit-ac')
                  }
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  <option value="transit-open">Open Roadway Transit (1.10× F_inf)</option>
                  <option value="transit-ac">AC Recirculated Cabin (0.42× F_inf)</option>
                </select>
              </div>

              <div>
                <label htmlFor="base-mask" className="mb-1 block font-semibold text-muted">
                  Baseline Commute Mask
                </label>
                <select
                  id="base-mask"
                  value={baseMask}
                  onChange={(e) => setBaseMask(e.target.value as MaskGrade)}
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="base-vent" className="mb-1 block font-semibold text-muted">
                  Home Window State
                </label>
                <select
                  id="base-vent"
                  value={baseVent}
                  onChange={(e) =>
                    setBaseVent(e.target.value as 'home-open-windows' | 'home-closed-windows')
                  }
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  <option value="home-open-windows">Windows Open (0.82× penetration)</option>
                  <option value="home-closed-windows">Windows Closed (0.52× penetration)</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-2.5">
                <span className="font-semibold text-text">Indoor HEPA Purifier Active</span>
                <input
                  type="checkbox"
                  checked={baseHepa}
                  onChange={(e) => setBaseHepa(e.target.checked)}
                  className="h-4 w-4 accent-rose-400"
                />
              </label>
            </div>
          </GlassCard>

          {/* Intervention ("After") Column */}
          <GlassCard className="border-emerald-500/40 p-5" hoverEffect={false}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-extrabold uppercase text-lime">
                HawaIQ Routine (After)
              </span>
              <CheckCircle2 className="h-4 w-4 text-lime" />
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="int-ex-hour">Shifted Exercise Start Hour</label>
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
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="int-ex-dur">Outdoor Exercise Duration</label>
                  <span className="font-mono text-lime">{intExDur} h</span>
                </div>
                <input
                  id="int-ex-dur"
                  type="range"
                  min={0}
                  max={3}
                  value={intExDur}
                  onChange={(e) => setIntExDur(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <label htmlFor="int-commute-mode" className="mb-1 block font-semibold text-muted">
                  Protected Commute Mode ({intCommuteHrs}h/day)
                </label>
                <select
                  id="int-commute-mode"
                  value={intCommuteMode}
                  onChange={(e) =>
                    setIntCommuteMode(e.target.value as 'transit-open' | 'transit-ac')
                  }
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  <option value="transit-ac">AC Recirculated Cabin (0.42× F_inf)</option>
                  <option value="transit-open">Open Roadway Transit (1.10× F_inf)</option>
                </select>
              </div>

              <div>
                <label htmlFor="int-mask" className="mb-1 block font-semibold text-muted">
                  Intervention Respirator Grade
                </label>
                <select
                  id="int-mask"
                  data-testid="int-mask-select"
                  value={intMask}
                  onChange={(e) => setIntMask(e.target.value as MaskGrade)}
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="int-vent" className="mb-1 block font-semibold text-muted">
                  Home Envelope Management
                </label>
                <select
                  id="int-vent"
                  value={intVent}
                  onChange={(e) =>
                    setIntVent(e.target.value as 'home-open-windows' | 'home-closed-windows')
                  }
                  className="w-full rounded-xl border border-border bg-[#091812] px-2.5 py-2 text-xs font-bold text-white"
                >
                  <option value="home-closed-windows">Windows Sealed During Peaks (0.52×)</option>
                  <option value="home-open-windows">Windows Open (0.82×)</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-2.5">
                <span className="font-semibold text-text">HEPA Sanctuary Active ({hepaEffPct}%)</span>
                <input
                  type="checkbox"
                  data-testid="int-hepa-checkbox"
                  checked={intHepa}
                  onChange={(e) => setIntHepa(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
            </div>
          </GlassCard>
        </div>

        {/* Right 6 Cols: 24-Hour Hourly Inhaled Dose Chart & Documented Assumptions */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <GlassCard className="p-5 sm:p-6" hoverEffect={false}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-text">
                  Hourly Inhaled PM2.5 Dose Trajectory (µg/hour)
                </h2>
                <p className="text-xs text-muted">
                  Rose bars = Baseline routine · Emerald bars = HawaIQ intervention routine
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
                      <div
                        className="w-1/2 rounded-t bg-rose/80"
                        style={{ height: `${bPct}%` }}
                      />
                      <div
                        className="w-1/2 rounded-t bg-lime"
                        style={{ height: `${aPct}%` }}
                      />
                    </div>
                    <span className="mt-1 text-center font-mono text-[9px] text-muted">
                      {h.hour % 3 === 0 ? String(h.hour).padStart(2, '0') : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          {/* Documented Mathematical Formula & Assumptions Ledger */}
          <GlassCard className="p-5 sm:p-6" hoverEffect={false}>
            <div className="flex items-center gap-2 font-display text-base font-bold text-text">
              <BookOpen className="h-4 w-4 text-lime" />
              <span>Documented Dosimetry Equation &amp; Scientific Assumptions</span>
            </div>
            <div className="mt-3 rounded-xl border border-border bg-[#05100c] p-3 font-mono text-xs text-emerald-300">
              Dose_PM2.5 (µg) = Σ [ C_ambient(t) × F_infiltration(env) × (1 − η_mask) × (1 − η_HEPA) × V_E(role, activity) × Δt ]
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
