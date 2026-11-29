'use client';

/**
 * Screen 4 — Indoor Air Lab
 *
 * Practical, budget-aware indoor air guidance and CADR sizing using a
 * single-zone steady-state mass-balance estimate.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  DollarSign,
  Fan,
  Flame,
  Home,
  Info,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  calculateHomeAirLab,
  type BudgetTier,
  type CookingSource,
  type EnvelopeSealing,
} from '@/lib/home-lab/indoor-air-lab';
import { whoPm25Multiple } from '@/lib/aqi/epa';
import { useHawaIQ } from '@/lib/hawaiq-context';
import { isCookingSource, isEnvelopeSealing } from '@/lib/validation/schemas';

const BUDGET_TIERS: { id: BudgetTier; label: string; badge: string }[] = [
  { id: 'zero-cost', label: 'Free habits only', badge: '$0 / ₹0' },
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
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-amber">
            <Home className="h-3.5 w-3.5" />
            <span>Indoor Air Lab · {selectedCity.name}</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Size filtration for your room and budget
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            For a {roomAreaM2} m² room when outdoor PM2.5 is {outdoorPm25} µg/m³, aim for{' '}
            <strong className="text-text">{result.requiredCadrM3H} m³/h CADR</strong> ({result.requiredCadrCfm} CFM), or pick a zero-cost or DIY step below.
          </p>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          <label htmlFor="lab-city-select" className="sr-only">
            Benchmark City
          </label>
          <select
            id="lab-city-select"
            value={selectedCity.id}
            onChange={(e) => selectCity(e.target.value)}
            className="w-full max-w-full rounded-xl border border-border bg-[#0b131b] px-3.5 py-2 text-xs font-semibold text-slate-100 sm:w-auto"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} (Outdoor PM2.5: {c.pm25} µg/m³)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Budget Tier Selector */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Budget tiers">
        {BUDGET_TIERS.map((tier) => {
          const active = budgetTier === tier.id;
          return (
            <button
              key={tier.id}
              type="button"
              role="radio"
              data-testid={`budget-tier-${tier.id}`}
              aria-checked={active}
              onClick={() => setBudgetTier(tier.id)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                active
                  ? 'border-white/30 bg-white/10'
                  : 'border-border bg-card hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-text">{tier.label}</span>
                <DollarSign className={`h-4 w-4 ${active ? 'text-lime' : 'text-muted'}`} />
              </div>
              <div className="mt-2 font-mono text-xs font-semibold text-lime">{tier.badge}</div>
            </button>
          );
        })}
      </div>

      {/* KPI Estimates */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-blue">
            Target CADR ({result.targetAch} ACH)
          </div>
          <div
            data-testid="lab-required-cadr"
            className="mt-2 font-display text-3xl font-extrabold text-text"
          >
            {result.requiredCadrM3H} <span className="text-sm font-medium text-muted">m³/h</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            {result.requiredCadrCfm} CFM · Volume {result.roomVolumeM3} m³
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-rose">
            Estimated Unmitigated Indoor
          </div>
          <div
            data-testid="lab-unmitigated-pm25"
            className="mt-2 font-display text-3xl font-extrabold text-rose"
          >
            {result.unmitigatedIndoorPm25} <span className="text-sm font-medium">µg/m³</span>
          </div>
          <div className="mt-1 text-xs text-muted">
            Steady-state estimate without active filtration
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-lime">
            Estimated Filtered Indoor
          </div>
          <div
            data-testid="lab-projected-pm25"
            className="mt-2 font-display text-3xl font-extrabold text-lime"
          >
            {result.projectedIndoorPm25} <span className="text-sm font-medium">µg/m³</span>
          </div>
          <div className="mt-1 font-mono text-xs text-muted">
            Est. <strong className="text-text">−{result.netReductionPct}%</strong> steady-state reduction
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="font-mono text-[11px] font-semibold uppercase text-amber">
            vs WHO 24-Hour Guideline
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold">
            {result.meetsWho24hGuideline ? (
              <span className="text-lime">Meets ≤ 15 µg/m³</span>
            ) : (
              <span className="text-amber">
                {whoPm25Multiple(result.projectedIndoorPm25).toFixed(1)}× WHO 15 µg/m³
              </span>
            )}
          </div>
          <div className="mt-1 text-[11px] leading-snug text-muted">
            {result.meetsWho24hGuideline
              ? 'Estimated steady-state indoor air reaches the 15 µg/m³ guideline.'
              : 'Seal window gaps or step up CADR to reach ≤ 15 µg/m³ during severe smog.'}
          </div>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 5 Cols: Room Physics Controls */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <GlassCard className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
              <Fan className="h-4 w-4 text-lime" />
              <span>Room details</span>
            </h2>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="lab-outdoor-pm25">Outdoor PM2.5</label>
                  <span className="font-mono text-text">{outdoorPm25} µg/m³</span>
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
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="lab-room-area">Room floor area</label>
                  <span className="font-mono text-text">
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
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="lab-ceiling-height">Ceiling height</label>
                  <span className="font-mono text-text">{ceilingHeightM} m</span>
                </div>
                <input
                  id="lab-ceiling-height"
                  type="range"
                  min={2.4}
                  max={4.2}
                  step={0.1}
                  value={ceilingHeightM}
                  onChange={(e) => setCeilingHeightM(Number(e.target.value))}
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-medium text-muted">
                  <label htmlFor="lab-target-ach">Target air changes per hour (ACH)</label>
                  <span className="font-mono text-text">{targetAch} h⁻¹</span>
                </div>
                <input
                  id="lab-target-ach"
                  type="range"
                  min={3}
                  max={8}
                  step={0.5}
                  value={targetAch}
                  onChange={(e) => setTargetAch(Number(e.target.value))}
                  className="w-full accent-teal-400"
                />
              </div>

              <div>
                <label htmlFor="lab-sealing" className="mb-1 block font-medium text-muted">
                  Window sealing
                </label>
                <select
                  id="lab-sealing"
                  value={sealing}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (isEnvelopeSealing(value)) setSealing(value);
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="leaky">Leaky / Unsealed Windows (1.35 ACH)</option>
                  <option value="standard">Standard Windows (0.75 ACH)</option>
                  <option value="tight">Weather-Stripped Tight Seal (0.38 ACH)</option>
                </select>
              </div>

              <div>
                <label htmlFor="lab-cooking" className="mb-1 flex items-center gap-1.5 font-medium text-muted">
                  <Flame className="h-3.5 w-3.5 text-amber" />
                  <span>Indoor cooking / smoke source</span>
                </label>
                <select
                  id="lab-cooking"
                  value={cookingSource}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (isCookingSource(value)) setCookingSource(value);
                  }}
                  className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <option value="none">No cooking / Bedroom (0 µg/h)</option>
                  <option value="electric-induction">Electric Induction (~280 µg/h)</option>
                  <option value="gas-unvented">Gas Burner, Unvented (~1,450 µg/h)</option>
                  <option value="frying-incense">Pan Frying or Incense (~3,800 µg/h)</option>
                </select>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-text">
              <BookOpen className="h-4 w-4 text-lime" />
              <span>Mass-Balance Model &amp; Assumptions</span>
            </div>
            <div className="mt-2.5 rounded-xl border border-border bg-[#070f17] p-3 font-mono text-xs text-teal-300">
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

        {/* Right 7 Cols: Evidence-Graded Options */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-text">
              Options by budget (clearly labelled estimates)
            </h2>
            <span className="font-mono text-[11px] text-muted">
              Peer-reviewed &amp; EPA references
            </span>
          </div>

          <div className="space-y-4" data-testid="interventions-catalog">
            {result.allInterventions.map((item) => {
              const isSelectedTier = item.tier === budgetTier;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-5 transition-colors ${
                    isSelectedTier
                      ? 'border-white/30 bg-white/[0.06]'
                      : 'border-border bg-card'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-surface2 px-2 py-0.5 font-mono text-xs font-semibold text-lime">
                          Est. −{item.estimatedReductionPctRange[0]}% to −{item.estimatedReductionPctRange[1]}% PM2.5
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface2 px-2 py-0.5 font-mono text-[11px] text-muted">
                          <Award className="h-3 w-3" />
                          {item.evidenceGrade}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-text">
                        {item.title}
                      </h3>
                    </div>

                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-text">{item.costBandUsd}</div>
                      <div className="text-xs text-muted">{item.costBandInr}</div>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-text/90">{item.howItWorks}</p>

                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-surface2 p-2.5 text-[11.5px] text-muted">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
                    <span>
                      <strong className="text-text">Limitations:</strong> {item.limitations}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 font-mono text-[11px] text-muted">
                    <span>Source: {item.citation}</span>
                    <span className="flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Fan className="h-3 w-3 text-lime" /> +{item.cadrAddedM3H} m³/h CADR
                      </span>
                      <span className="flex items-center gap-1">
                        <Zap className="h-3 w-3 text-amber" /> {item.powerWatts} W
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
