/**
 * HawaIQ Home Air Lab — Deterministic Indoor Mass-Balance & Budget Guidance Engine
 *
 * Uses a single-zone steady-state indoor particulate mass-balance equation
 * (Nazaroff, 2004; ASHRAE Standard 62.2; US EPA Guide to Air Cleaners in the Home):
 *
 *   C_in = (P · λ_v · C_out + S_in / V) / (λ_v + λ_d + CADR / V)
 *
 * where:
 *   - C_out  = outdoor PM2.5 concentration (µg/m³)
 *   - V      = room volume (Area_m2 × CeilingHeight_m, in m³)
 *   - P      = building envelope penetration factor (0..1)
 *   - λ_v    = natural air exchange rate (ACH, h⁻¹)
 *   - λ_d    = gravitational/surface deposition loss rate (0.15 h⁻¹ for PM2.5)
 *   - S_in   = indoor emission rate (µg/h) from cooking, incense, or frying
 *   - CADR   = Clean Air Delivery Rate of active filtration (m³/h)
 *
 * All outputs are explicitly labelled as engineering steady-state estimates with
 * documented assumptions and peer-reviewed evidence citations.
 */

export type EnvelopeSealing = 'leaky' | 'standard' | 'tight';
export type CookingSource = 'none' | 'electric-induction' | 'gas-unvented' | 'frying-incense';
export type BudgetTier = 'zero-cost' | 'budget-diy' | 'mid-hepa' | 'whole-home';

export interface HomeLabInput {
  outdoorPm25: number;
  roomAreaM2: number;
  ceilingHeightM: number;
  sealing: EnvelopeSealing;
  cookingSource: CookingSource;
  budgetTier: BudgetTier;
  targetAch?: number;
}

export interface EvidenceIntervention {
  id: string;
  title: string;
  tier: BudgetTier;
  costBandUsd: string;
  costBandInr: string;
  powerWatts: number;
  cadrAddedM3H: number;
  estimatedReductionPctRange: [number, number];
  evidenceGrade: 'High (Peer-Reviewed / EPA)' | 'Moderate (Field Trial)' | 'Foundational (Physics Mass-Balance)';
  citation: string;
  howItWorks: string;
  limitations: string;
}

export interface HomeLabResult {
  roomVolumeM3: number;
  targetAch: number;
  requiredCadrM3H: number;
  requiredCadrCfm: number;
  unmitigatedIndoorPm25: number;
  projectedIndoorPm25: number;
  netReductionPct: number;
  meetsWho24hGuideline: boolean;
  recommendedCadrM3H: number;
  activeInterventions: EvidenceIntervention[];
  allInterventions: EvidenceIntervention[];
  massBalanceParams: {
    penetrationFactor: number;
    airExchangePerHour: number;
    depositionRatePerHour: number;
    indoorEmissionUgPerHour: number;
    effectiveCadrM3H: number;
  };
  assumptions: string[];
}

const ENVELOPE_PARAMS: Record<EnvelopeSealing, { P: number; lambdaV: number; label: string }> = {
  leaky: {
    P: 0.85,
    lambdaV: 1.35,
    label: 'Unsealed / Louvered / Open Gaps (1.35 ACH, P = 0.85)',
  },
  standard: {
    P: 0.72,
    lambdaV: 0.75,
    label: 'Standard Masonry / Aluminum Casement (0.75 ACH, P = 0.72)',
  },
  tight: {
    P: 0.55,
    lambdaV: 0.38,
    label: 'Weather-Stripped Double-Glazed Sanctuary (0.38 ACH, P = 0.55)',
  },
};

const INDOOR_SOURCES_UG_PER_HOUR: Record<CookingSource, { rateUgH: number; label: string }> = {
  none: { rateUgH: 0, label: 'No combustion / Bedroom sanctuary' },
  'electric-induction': { rateUgH: 280, label: 'Induction / Light boiling (~280 µg/h)' },
  'gas-unvented': { rateUgH: 1450, label: 'Gas burner without range hood (~1,450 µg/h)' },
  'frying-incense': { rateUgH: 3800, label: 'High-heat pan frying or incense (~3,800 µg/h)' },
};

const DEPOSITION_RATE_PM25 = 0.15; // h⁻¹ (Nazaroff 2004 fine aerosol surface deposition)
const WHO_24H_PM25 = 15.0;
/** 1 CFM = 1.699 m³/h. */
const M3H_PER_CFM = 1.699;

interface MassBalanceInput {
  penetration: number;
  airExchangePerHour: number;
  outdoorPm25: number;
  sourceUgPerHour: number;
  volumeM3: number;
  cadrM3H: number;
}

/**
 * Single-zone steady-state indoor PM2.5 (Nazaroff 2004):
 *   C_in = (P·λ_v·C_out + S/V) / (λ_v + λ_d + CADR/V)
 */
export function steadyStateIndoorPm25(m: MassBalanceInput): number {
  return (
    (m.penetration * m.airExchangePerHour * m.outdoorPm25 + m.sourceUgPerHour / m.volumeM3) /
    (m.airExchangePerHour + DEPOSITION_RATE_PM25 + m.cadrM3H / m.volumeM3)
  );
}

interface TierParameters {
  penetration: number;
  airExchangePerHour: number;
  sourceUgPerHour: number;
  cadrM3H: number;
  /** Indexes into the intervention catalog added on top of the zero-cost protocol. */
  extraInterventionIndexes: readonly number[];
}

type TierAdjustment = (
  env: { P: number; lambdaV: number },
  sourceUgPerHour: number,
  cadr: { diy: number; hepa: number; wholeHome: number }
) => TierParameters;

const round2 = (value: number): number => Number(value.toFixed(2));

/**
 * How each budget tier changes the mass-balance inputs. Behavioural measures
 * (timing windows, closing gaps, lids/exhaust while cooking) reduce effective
 * infiltration and indoor source strength; paid tiers add filtration CADR.
 */
const TIER_ADJUSTMENTS: Record<BudgetTier, TierAdjustment> = {
  'zero-cost': (env, source) => ({
    penetration: env.P,
    airExchangePerHour: round2(env.lambdaV * 0.78),
    sourceUgPerHour: Math.round(source * 0.65),
    cadrM3H: 0,
    extraInterventionIndexes: [],
  }),
  'budget-diy': (env, source, cadr) => ({
    penetration: env.P,
    airExchangePerHour: round2(env.lambdaV * 0.78),
    sourceUgPerHour: Math.round(source * 0.5),
    cadrM3H: cadr.diy,
    extraInterventionIndexes: [1],
  }),
  'mid-hepa': (env, source, cadr) => ({
    penetration: env.P,
    airExchangePerHour: round2(env.lambdaV * 0.72),
    sourceUgPerHour: Math.round(source * 0.4),
    cadrM3H: cadr.hepa,
    extraInterventionIndexes: [2],
  }),
  'whole-home': (_env, source, cadr) => ({
    penetration: 0.52,
    airExchangePerHour: 0.35,
    sourceUgPerHour: Math.round(source * 0.18),
    cadrM3H: cadr.wholeHome,
    extraInterventionIndexes: [2, 3],
  }),
};


export function calculateHomeAirLab(input: HomeLabInput): HomeLabResult {
  const area = Math.max(6, Math.min(200, input.roomAreaM2));
  const height = Math.max(2.2, Math.min(5.0, input.ceilingHeightM));
  const volume = Number((area * height).toFixed(1));
  const targetAch = Math.max(3, Math.min(8, input.targetAch ?? 5));

  // Required CADR for target air changes per hour (ASHRAE / AHAM 4.8–5.0 ACH rule)
  const requiredCadrM3H = Math.round(volume * targetAch);
  const requiredCadrCfm = Math.round(requiredCadrM3H / M3H_PER_CFM);

  const env = ENVELOPE_PARAMS[input.sealing] ?? ENVELOPE_PARAMS.standard;
  const src = INDOOR_SOURCES_UG_PER_HOUR[input.cookingSource] ?? INDOOR_SOURCES_UG_PER_HOUR.none;
  const cOut = Math.max(1, input.outdoorPm25);

  // Unmitigated steady-state indoor concentration (CADR = 0, before source control)
  const unmitigatedRaw = steadyStateIndoorPm25({
    penetration: env.P,
    airExchangePerHour: env.lambdaV,
    outdoorPm25: cOut,
    sourceUgPerHour: src.rateUgH,
    volumeM3: volume,
    cadrM3H: 0,
  });
  const unmitigatedIndoorPm25 = Number(unmitigatedRaw.toFixed(1));

  // Build evidence-backed catalog scaled to the room's volume
  const diyCadr = Math.min(420, Math.round(requiredCadrM3H * 0.95));
  const hepaCadr = Math.round(requiredCadrM3H * 1.05);
  const wholeHomeCadr = Math.round(requiredCadrM3H * 1.45);

  const allInterventions: EvidenceIntervention[] = [
    {
      id: 'diurnal-vent-protocol',
      title: 'Diurnal Boundary-Layer Ventilation + Wet Microfiber Protocol',
      tier: 'zero-cost',
      costBandUsd: '$0',
      costBandInr: '₹0',
      powerWatts: 0,
      cadrAddedM3H: 0,
      estimatedReductionPctRange: [18, 32],
      evidenceGrade: 'Foundational (Physics Mass-Balance)',
      citation: 'US EPA Indoor Air Quality Guide (2023); Chen & Zhao (2011) Atmos. Environ.',
      howItWorks:
        'Seal street-facing windows during 06:00–10:00 and 19:00–23:00 thermal inversion peaks; cross-ventilate only during the 13:30–16:00 solar mixing trough and replace dry sweeping with damp mopping to prevent coarse PM10 resuspension.',
      limitations:
        'Does not actively scrub infiltrated fine PM2.5 once inside; limited to ~30% reduction during multi-day regional smog episodes.',
    },
    {
      id: 'corsi-rosenthal-box',
      title: `Corsi-Rosenthal MERV-13 DIY Box-Fan Filter (${diyCadr} m³/h CADR)`,
      tier: 'budget-diy',
      costBandUsd: '$35–$55',
      costBandInr: '₹2,400–₹4,200',
      powerWatts: 45,
      cadrAddedM3H: diyCadr,
      estimatedReductionPctRange: [52, 74],
      evidenceGrade: 'High (Peer-Reviewed / EPA)',
      citation: 'Dal Porto et al. (2022) Science of the Total Environment; US EPA DIY Air Cleaner Research.',
      howItWorks:
        'Shrouds a 20-inch box fan onto pleated MERV-13 / ISO ePM1 panels, delivering high volumetric airflow across low pressure drop to achieve ~4.5 ACH in a standard bedroom.',
      limitations:
        'Higher acoustic noise (~52 dBA on medium-high) than commercial Brushless DC purifiers; requires filter panel replacement every 4–6 months.',
    },
    {
      id: 'true-hepa-h13',
      title: `True HEPA H13 + Activated Carbon Sanctuary Purifier (${hepaCadr} m³/h CADR)`,
      tier: 'mid-hepa',
      costBandUsd: '$120–$210',
      costBandInr: '₹9,500–₹16,500',
      powerWatts: 32,
      cadrAddedM3H: hepaCadr,
      estimatedReductionPctRange: [68, 86],
      evidenceGrade: 'High (Peer-Reviewed / EPA)',
      citation: 'AHAM AC-1 Standard; Barn et al. (2018) Environ. Health Perspectives.',
      howItWorks:
        `Captures ≥99.95% of single-pass 0.3 µm particles at ${targetAch} ACH while activated carbon adsorbs traffic NO2 and volatile organic compounds.`,
      limitations:
        `Effective only when doors and windows of the target room (${volume} m³) remain closed; operating with open windows cuts steady-state efficiency by more than half.`,
    },
    {
      id: 'sanctuary-envelope-plus-hepa',
      title: `Weather-Stripped Envelope + High-CADR Dual HEPA + Ducted Exhaust (${wholeHomeCadr} m³/h CADR)`,
      tier: 'whole-home',
      costBandUsd: '$320–$580',
      costBandInr: '₹26,000–₹48,000',
      powerWatts: 58,
      cadrAddedM3H: wholeHomeCadr,
      estimatedReductionPctRange: [82, 93],
      evidenceGrade: 'High (Peer-Reviewed / EPA)',
      citation: 'ASHRAE Standard 62.2; Singer et al. (2017) Indoor Air — Kitchen Hood Capture Efficiency.',
      howItWorks:
        `Combines EPDM window weather-stripping (cutting natural infiltration λ_v to ≤0.38 h⁻¹), exterior-vented kitchen capture during cooking, and oversized H13 HEPA filtration (${targetAch + 2} ACH).`,
      limitations:
        'In tightly sealed bedrooms (<0.4 ACH) occupied overnight by 2+ people, monitor indoor CO2 (<1,000 ppm) and crack an interior door to adjacent filtered rooms.',
    },
  ];

  // Determine effective parameters after applying the chosen budget tier
  // (unknown tiers from unvalidated callers are treated as the top tier).
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  const adjust = TIER_ADJUSTMENTS[input.budgetTier] ?? TIER_ADJUSTMENTS['whole-home'];
  const tier = adjust(env, src.rateUgH, { diy: diyCadr, hepa: hepaCadr, wholeHome: wholeHomeCadr });
  const activeInterventions: EvidenceIntervention[] = [
    allInterventions[0],
    ...tier.extraInterventionIndexes.map((i) => allInterventions[i]),
  ];

  const projectedRaw = steadyStateIndoorPm25({
    penetration: tier.penetration,
    airExchangePerHour: tier.airExchangePerHour,
    outdoorPm25: cOut,
    sourceUgPerHour: tier.sourceUgPerHour,
    volumeM3: volume,
    cadrM3H: tier.cadrM3H,
  });
  const projectedIndoorPm25 = Number(Math.max(1.2, projectedRaw).toFixed(1));
  const netReductionPct =
    unmitigatedIndoorPm25 > 0
      ? Number(
          Math.max(0, ((unmitigatedIndoorPm25 - projectedIndoorPm25) / unmitigatedIndoorPm25) * 100).toFixed(1)
        )
      : 0;

  return {
    roomVolumeM3: volume,
    targetAch,
    requiredCadrM3H,
    requiredCadrCfm,
    unmitigatedIndoorPm25,
    projectedIndoorPm25,
    netReductionPct,
    meetsWho24hGuideline: projectedIndoorPm25 <= WHO_24H_PM25,
    recommendedCadrM3H: tier.cadrM3H || requiredCadrM3H,
    activeInterventions,
    allInterventions,
    massBalanceParams: {
      penetrationFactor: tier.penetration,
      airExchangePerHour: tier.airExchangePerHour,
      depositionRatePerHour: DEPOSITION_RATE_PM25,
      indoorEmissionUgPerHour: tier.sourceUgPerHour,
      effectiveCadrM3H: tier.cadrM3H,
    },
    assumptions: [
      `Single-zone steady-state mass balance: C_in = (P·λ_v·C_out + S_in/V) / (λ_v + λ_d + CADR/V) (Nazaroff, 2004).`,
      `Room volume V = ${area} m² × ${height} m = ${volume} m³; target filtration rate = ${targetAch} Air Changes per Hour (ASHRAE / AHAM guidance).`,
      `Envelope setting: ${env.label}; fine aerosol gravitational deposition loss λ_d = ${DEPOSITION_RATE_PM25} h⁻¹.`,
      `Indoor source setting: ${src.label}. Estimates reflect steady-state equilibrium and do not replace calibrated optical particle counter measurements.`,
    ],
  };
}
