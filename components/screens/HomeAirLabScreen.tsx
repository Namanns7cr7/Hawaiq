'use client';

/**
 * Screen 4 — Home Air Lab
 *
 * Practical, budget-aware indoor air quality guidance supported by peer-reviewed
 * evidence and clearly labelled steady-state mass-balance estimates.
 * Computes room volume, required Clean Air Delivery Rate (CADR in m³/h and CFM),
 * and compares zero-cost behavioral ventilation, DIY Corsi-Rosenthal MERV-13 box
 * filtration, commercial True HEPA H13 purifiers, and whole-home sanctuary sealing.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  DollarSign,
  Fan,
  Flame,
  Home,
  Info,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { GlassCard } from '@/components/GlassCard';
import { TactileCard } from '@/components/physics';
import {
  calculateHomeAirLab,
  type BudgetTier,
  type CookingSource,
  type EnvelopeSealing,
} from '@/lib/home-lab/indoor-air-lab';
import { useHawaIQ } from '@/lib/hawaiq-context';

const BUDGET_TIERS: { id: BudgetTier; label: string; badge: string }[] = [
  { id: 'zero-cost', label: 'Zero-Cost Protocol', badge: '$0 / ₹0' },
  { id: 'budget-diy', label: 'DIY Corsi-Rosenthal', badge: '$35–$55 / ₹2.4k–₹4.2k' },
  { id: 'mid-hepa', label: 'True HEPA H13', badge: '$120–$210 / ₹9.5k–₹16.5k' },
  { id: 'whole-home', label: 'Sanctuary + Envelope', badge: '$320–$580 / ₹26k–₹48k' },
];

export function HomeAirLabScreen() {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  const [outdoorPm25, setOutdoorPm25] = useState<number>(selectedCity.pm25);
  const [roomAreaM2, setRoomAreaM2] = useState<number>(22);
  const [ceilingHeightM, setCeilingHeightM] = useState<number>(2.8);
  const [targetAch, setTargetAch] = useState<number>(5);
  const [sealing, setSealing] = useState<EnvelopeSealing>('standard');
  const [cookingSource, setCookingSource] = useState<CookingSource>('electric-induction');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('mid-hepa');

  // Sync outdoor PM2.5 when the user changes the global city
  useEffect(() => {
    setOutdoorPm25(selectedCity.pm25);
  }, [selectedCity.id, selectedCity.pm25]);

  const result = useMemo(
    () =>
      calculateHomeAirLab({
        outdoorPm25,
        roomAreaM2,
        ceilingHeightM,
        sealing,
        cookingSource,
        budgetTier,
        targetAch,
      }),
    [outdoorPm25, roomAreaM2, ceilingHeightM, sealing, cookingSource, budgetTier, targetAch]
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-[26px] border border-border bg-surface p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs font-bold text-amber">
            <Home className="h-3.5 w-3.5" />
            <span>Screen 4 · Home Air Lab (Indoor Mass-Balance &amp; CADR Engineering)</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Budget-Aware Indoor Clean-Air Lab — {selectedCity.name}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Size your room’s required Clean Air Delivery Rate (CADR) and compare evidence-graded interventions from $0 diurnal ventilation timing to DIY MERV-13 and True HEPA H13 filtration.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="lab-city-select" className="sr-only">
            Benchmark City
          </label>
          <select
            id="lab-city-select"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="rounded-xl border border-border bg-[#091812] px-3.5 py-2.5 text-xs font-bold text-white"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} (Outdoor PM2.5: {c.pm25} µg/m³)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Budget Tier Selector Bar */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Budget tiers">
        {BUDGET_TIERS.map((tier) => {
          const active = budgetTier === tier.id;
          return (
            <button
              key={tier.id}
              type="button"
              data-testid={`budget-tier-${tier.id}`}
              aria-pressed={active}
              onClick={() => setBudgetTier(tier.id)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                active
                  ? 'border-lime bg-lime/15 shadow-glow-lime'
                  : 'border-border bg-surface2 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-extrabold text-text">{tier.label}</span>
                <DollarSign className={`h-4 w-4 ${active ? 'text-lime' : 'text-muted'}`} />
              </div>
              <div className="mt-2 font-mono text-xs font-bold text-lime">{tier.badge}</div>
            </button>
          );
        })}
      </div>

      {/* Top 4 Engineering Estimate KPI Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-teal">
            Required CADR ({result.targetAch} ACH)
          </div>
          <div
            data-testid="lab-required-cadr"
            className="mt-2 font-display text-3xl font-extrabold text-teal"
          >
            {result.requiredCadrM3H} <span className="text-base font-semibold">m³/h</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            {result.requiredCadrCfm} CFM · Room Volume: {result.roomVolumeM3} m³
          </div>
          <div className="mt-1 text-[11px] text-muted">
            Formula: Volume × Target ACH (ASHRAE / AHAM standard)
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-rose">
            Unmitigated Indoor PM2.5
          </div>
          <div
            data-testid="lab-unmitigated-pm25"
            className="mt-2 font-display text-3xl font-extrabold text-rose"
          >
            {result.unmitigatedIndoorPm25} <span className="text-base font-semibold">µg/m³</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            Steady-state estimate without active filtration
          </div>
          <div className="mt-1 text-[11px] text-muted">
            Outdoor: {outdoorPm25} µg/m³ + Indoor emission source
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-lime">
            Projected Filtered PM2.5
          </div>
          <div
            data-testid="lab-projected-pm25"
            className="mt-2 font-display text-3xl font-extrabold text-lime"
          >
            {result.projectedIndoorPm25} <span className="text-base font-semibold">µg/m³</span>
          </div>
          <div className="mt-1 font-mono text-xs text-text">
            <strong>−{result.netReductionPct}%</strong> steady-state mass-balance reduction
          </div>
          <div className="mt-1 text-[11px] text-muted">
            Active CADR: {result.massBalanceParams.effectiveCadrM3H} m³/h (Model Estimate)
          </div>
        </GlassCard>

        <GlassCard className="p-5" hoverEffect={false}>
          <div className="font-mono text-xs font-bold uppercase text-amber">
            WHO 24-Hour Compliance
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold">
            {result.meetsWho24hGuideline ? (
              <span className="text-lime">Meets ≤ 15 µg/m³</span>
            ) : (
              <span className="text-amber">
                {(result.projectedIndoorPm25 / 15).toFixed(1)}× WHO 15 µg/m³
              </span>
            )}
          </div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            {result.meetsWho24hGuideline
              ? 'Projected steady-state indoor air reaches the WHO 2021 24-hour safe guideline.'
              : 'Increase CADR or tighten window envelope sealing to reach ≤ 15 µg/m³ under severe outdoor smog.'}
          </div>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Room Physics & Mass-Balance Parameter Sliders */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <GlassCard className="p-5 sm:p-6" hoverEffect={false}>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <Fan className="h-4 w-4 text-lime" />
              <span>Room Geometry &amp; Envelope Controls</span>
            </h2>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="lab-outdoor-pm25">Outdoor Ambient PM2.5</label>
                  <span className="font-mono text-lime">{outdoorPm25} µg/m³</span>
                </div>
                <input
                  id="lab-outdoor-pm25"
                  data-testid="lab-outdoor-pm25-slider"
                  type="range"
                  min={5}
                  max={350}
                  step={1}
                  value={outdoorPm25}
                  onChange={(e) => setOutdoorPm25(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="lab-room-area">Room Floor Area</label>
                  <span className="font-mono text-lime">
                    {roomAreaM2} m² ({Math.round(roomAreaM2 * 10.764)} sq ft)
                  </span>
                </div>
                <input
                  id="lab-room-area"
                  data-testid="lab-room-area-slider"
                  type="range"
                  min={8}
                  max={100}
                  step={1}
                  value={roomAreaM2}
                  onChange={(e) => setRoomAreaM2(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="lab-ceiling-height">Ceiling Height</label>
                  <span className="font-mono text-lime">{ceilingHeightM} m</span>
                </div>
                <input
                  id="lab-ceiling-height"
                  type="range"
                  min={2.4}
                  max={4.2}
                  step={0.1}
                  value={ceilingHeightM}
                  onChange={(e) => setCeilingHeightM(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-semibold text-muted">
                  <label htmlFor="lab-target-ach">Target Air Changes per Hour (ACH)</label>
                  <span className="font-mono text-lime">{targetAch} h⁻¹</span>
                </div>
                <input
                  id="lab-target-ach"
                  type="range"
                  min={3}
                  max={8}
                  step={0.5}
                  value={targetAch}
                  onChange={(e) => setTargetAch(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <label htmlFor="lab-sealing" className="mb-1 block font-semibold text-muted">
                  Building Envelope Air Tightness
                </label>
                <select
                  id="lab-sealing"
                  value={sealing}
                  onChange={(e) => setSealing(e.target.value as EnvelopeSealing)}
                  className="w-full rounded-xl border border-border bg-[#091812] px-3 py-2.5 text-xs font-bold text-white"
                >
                  <option value="leaky">Leaky / Unsealed Windows (1.35 ACH, P = 0.85)</option>
                  <option value="standard">Standard Masonry / Casement (0.75 ACH, P = 0.72)</option>
                  <option value="tight">Weather-Stripped Tight Sanctuary (0.38 ACH, P = 0.55)</option>
                </select>
              </div>

              <div>
                <label htmlFor="lab-cooking" className="mb-1 flex items-center gap-1.5 font-semibold text-muted">
                  <Flame className="h-3.5 w-3.5 text-amber" />
                  <span>Indoor Particulate Source</span>
                </label>
                <select
                  id="lab-cooking"
                  value={cookingSource}
                  onChange={(e) => setCookingSource(e.target.value as CookingSource)}
                  className="w-full rounded-xl border border-border bg-[#091812] px-3 py-2.5 text-xs font-bold text-white"
                >
                  <option value="none">No Combustion / Bedroom Sanctuary (0 µg/h)</option>
                  <option value="electric-induction">Electric Induction / Boiling (~280 µg/h)</option>
                  <option value="gas-unvented">Gas Stove Without Range Hood (~1,450 µg/h)</option>
                  <option value="frying-incense">Pan Frying or Incense (~3,800 µg/h)</option>
                </select>
              </div>
            </div>
          </GlassCard>

          {/* Mass-Balance Equation & Assumptions Card */}
          <GlassCard className="p-5" hoverEffect={false}>
            <div className="flex items-center gap-2 font-display text-sm font-bold text-text">
              <BookOpen className="h-4 w-4 text-lime" />
              <span>Single-Zone Steady-State Mass-Balance Equation</span>
            </div>
            <div className="mt-2.5 rounded-xl border border-border bg-[#05100c] p-3 font-mono text-xs text-emerald-300">
              C_in = (P · λ_v · C_out + S_in / V) / (λ_v + λ_d + CADR / V)
            </div>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              {result.assumptions.map((a, i) => (
                <li key={i} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lime" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>

        {/* Right 7 Cols: Evidence-Graded Interventions Catalog */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-text">
              Evidence-Graded Indoor Interventions (Clearly Labelled Estimates)
            </h2>
            <span className="rounded-lg border border-border bg-surface2 px-2.5 py-1 font-mono text-[11px] text-muted">
              Peer-Reviewed &amp; EPA Guidance
            </span>
          </div>

          <div className="space-y-4" data-testid="interventions-catalog">
            {result.allInterventions.map((item) => {
              const isSelectedTier = item.tier === budgetTier;
              return (
                <TactileCard
                  key={item.id}
                  className={`rounded-2xl border p-5 transition-all ${
                    isSelectedTier
                      ? 'border-lime bg-lime/10 shadow-glow-lime'
                      : 'border-border bg-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-extrabold text-lime">
                          Est. −{item.estimatedReductionPctRange[0]}% to −{item.estimatedReductionPctRange[1]}% Indoor PM2.5
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface2 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-teal">
                          <Award className="h-3 w-3" />
                          {item.evidenceGrade}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-extrabold text-text">
                        {item.title}
                      </h3>
                    </div>

                    <div className="text-right font-mono">
                      <div className="text-sm font-extrabold text-text">{item.costBandUsd}</div>
                      <div className="text-xs text-muted">{item.costBandInr}</div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-text/90">{item.howItWorks}</p>

                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11.5px] text-muted">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
                    <span>
                      <strong className="text-text">Operating Boundary &amp; Limitation:</strong>{' '}
                      {item.limitations}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 font-mono text-[11px] text-muted">
                    <span>Citation: {item.citation}</span>
                    <span className="flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Fan className="h-3 w-3 text-lime" /> +{item.cadrAddedM3H} m³/h CADR
                      </span>
                      <span className="flex items-center gap-1">
                        <Zap className="h-3 w-3 text-amber" /> {item.powerWatts} W
                      </span>
                    </span>
                  </div>
                </TactileCard>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
