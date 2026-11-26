/**
 * HawaIQ Exposure Digital Twin — Deterministic Respiratory Dosimetry Engine
 *
 * Computes reproducible, transparent before-and-after inhaled PM2.5 and PM10
 * dose comparisons across a 24-hour family routine.
 *
 * Core Dosimetry Formula:
 *   Dose_i (µg) = C_ambient(t_i) × F_infiltration(env_i) × (1 - η_mask_i)
 *                 × (1 - η_purifier_i) × V_E(profile, activity_i) × Δt_i
 *
 * Documented Reference Sources:
 *  1. US EPA Exposure Factors Handbook (2011 / 2024 Chapter 6: Inhalation Rates)
 *     for age- and exertion-specific minute ventilation rates (m³/h).
 *  2. Chen & Zhao (2011) Atmospheric Environment — Indoor/outdoor particulate
 *     infiltration factors (F_inf) across building envelope & transit modes.
 *  3. NIOSH / CEN EN 149 assigned protection & real-world filtration factors
 *     for surgical, KN95/KF94, and fit-tested N95 respirators.
 *  4. Berkeley Earth (Muller & Muller, 2015) PM2.5 cigarette equivalence
 *     heuristic (22 µg/m³ 24-h exposure ≈ 1 cigarette equivalent at standard
 *     adult tidal volume — presented strictly as a mass-exposure illustration,
 *     never a medical diagnosis).
 */

import type { CityPollutionSnapshot } from '@/lib/aqi/types';

export type FamilyMemberRole =
  | 'child'
  | 'toddler'
  | 'adult'
  | 'senior'
  | 'asthmatic'
  | 'pregnant';

export type ActivityLevel = 'sleep' | 'rest' | 'light' | 'moderate' | 'vigorous';

export type MicroEnvironment =
  | 'outdoor-street'
  | 'outdoor-park'
  | 'transit-open'
  | 'transit-ac'
  | 'home-open-windows'
  | 'home-closed-windows'
  | 'school-classroom'
  | 'office-hvac';

export type MaskGrade = 'none' | 'cloth-surgical' | 'kn95-kf94' | 'n95-fit';

export interface FamilyProfileMeta {
  role: FamilyMemberRole;
  label: string;
  ageRange: string;
  description: string;
  /** Inhalation rate (m³/hour) by activity level — US EPA Exposure Factors Handbook */
  ventilationM3PerHour: Record<ActivityLevel, number>;
  /** Recommended daily PM2.5 inhaled dose threshold (µg/day) based on WHO 15 µg/m³ × 24h baseline volume */
  whoReferenceDoseUgPerDay: number;
}

export const FAMILY_PROFILES: Record<FamilyMemberRole, FamilyProfileMeta> = {
  toddler: {
    role: 'toddler',
    label: 'Toddler / Young Child',
    ageRange: '1–5 yrs',
    description: 'Developing alveoli and higher breathing volume per kg of body mass.',
    ventilationM3PerHour: {
      sleep: 0.24,
      rest: 0.32,
      light: 0.52,
      moderate: 0.88,
      vigorous: 1.32,
    },
    whoReferenceDoseUgPerDay: 115,
  },
  child: {
    role: 'child',
    label: 'School-Age Child',
    ageRange: '6–14 yrs',
    description: 'Active outdoor sports, school commutes, and playground exposure windows.',
    ventilationM3PerHour: {
      sleep: 0.34,
      rest: 0.45,
      light: 0.78,
      moderate: 1.42,
      vigorous: 2.25,
    },
    whoReferenceDoseUgPerDay: 185,
  },
  adult: {
    role: 'adult',
    label: 'Working Adult',
    ageRange: '18–60 yrs',
    description: 'Peak rush-hour transit exposure combined with office/home microenvironments.',
    ventilationM3PerHour: {
      sleep: 0.42,
      rest: 0.54,
      light: 0.92,
      moderate: 1.68,
      vigorous: 2.85,
    },
    whoReferenceDoseUgPerDay: 240,
  },
  senior: {
    role: 'senior',
    label: 'Older Adult / Grandparent',
    ageRange: '65+ yrs',
    description: 'Sensitive cardiovascular and pulmonary reserve; benefits from low-PM morning walk timing.',
    ventilationM3PerHour: {
      sleep: 0.38,
      rest: 0.48,
      light: 0.82,
      moderate: 1.38,
      vigorous: 2.1,
    },
    whoReferenceDoseUgPerDay: 210,
  },
  asthmatic: {
    role: 'asthmatic',
    label: 'Asthma / Sensitive Airways',
    ageRange: 'Any age',
    description: 'Hyper-responsive bronchial airways sensitive to sharp PM2.5 and NO2 spikes.',
    ventilationM3PerHour: {
      sleep: 0.4,
      rest: 0.52,
      light: 0.9,
      moderate: 1.6,
      vigorous: 2.55,
    },
    whoReferenceDoseUgPerDay: 165,
  },
  pregnant: {
    role: 'pregnant',
    label: 'Expectant Mother',
    ageRange: 'Adult (+20% tidal volume)',
    description: 'Physiologically elevated minute ventilation; minimizing ultrafine PM2.5 spikes is critical.',
    ventilationM3PerHour: {
      sleep: 0.5,
      rest: 0.64,
      light: 1.08,
      moderate: 1.85,
      vigorous: 2.75,
    },
    whoReferenceDoseUgPerDay: 220,
  },
};

/** Microenvironment outdoor-to-indoor PM2.5 infiltration factor (F_inf) */
export const MICROENVIRONMENT_FACTORS: Record<
  MicroEnvironment,
  { label: string; pm25Infiltration: number; pm10Infiltration: number; note: string }
> = {
  'outdoor-street': {
    label: 'Outdoor Street / Traffic Corridor',
    pm25Infiltration: 1.15,
    pm10Infiltration: 1.25,
    note: '1.15× urban background due to near-roadway tailpipe & brake-dust resuspension.',
  },
  'outdoor-park': {
    label: 'Outdoor Park / Green Buffer',
    pm25Infiltration: 0.9,
    pm10Infiltration: 0.85,
    note: '0.90× urban background away from direct arterial traffic.',
  },
  'transit-open': {
    label: 'Open Transit (Auto / Bus / Bike / Walk)',
    pm25Infiltration: 1.1,
    pm10Infiltration: 1.18,
    note: '1.10× ambient in roadway plume without cabin filtration.',
  },
  'transit-ac': {
    label: 'Enclosed Metro / Car AC Recirculate',
    pm25Infiltration: 0.42,
    pm10Infiltration: 0.35,
    note: '0.42× ambient with cabin recirculation and cabin filter engaged.',
  },
  'home-open-windows': {
    label: 'Home (Natural Ventilation / Windows Open)',
    pm25Infiltration: 0.82,
    pm10Infiltration: 0.72,
    note: '0.82× ambient penetration through open windows.',
  },
  'home-closed-windows': {
    label: 'Home (Windows Closed, No Purifier)',
    pm25Infiltration: 0.52,
    pm10Infiltration: 0.38,
    note: '0.52× ambient infiltration across standard residential building envelope.',
  },
  'school-classroom': {
    label: 'School Classroom / Campus Indoor',
    pm25Infiltration: 0.58,
    pm10Infiltration: 0.45,
    note: '0.58× ambient typical mixed-mode classroom infiltration.',
  },
  'office-hvac': {
    label: 'Commercial Office (Central MERV-13 HVAC)',
    pm25Infiltration: 0.32,
    pm10Infiltration: 0.22,
    note: '0.32× ambient behind central HVAC filtration.',
  },
};

/** Real-world particulate filtration efficiency (0..1) accounting for typical face-seal leakage */
export const MASK_EFFICIENCY: Record<
  MaskGrade,
  { label: string; pm25Reduction: number; pm10Reduction: number; note: string }
> = {
  none: {
    label: 'No Mask',
    pm25Reduction: 0,
    pm10Reduction: 0,
    note: '0% respiratory filtration.',
  },
  'cloth-surgical': {
    label: 'Cloth / Loose Surgical Mask',
    pm25Reduction: 0.32,
    pm10Reduction: 0.48,
    note: '32% effective PM2.5 reduction due to edge bypass.',
  },
  'kn95-kf94': {
    label: 'Earloop KN95 / KF94 Respirator',
    pm25Reduction: 0.78,
    pm10Reduction: 0.86,
    note: '78% real-world PM2.5 reduction with snug nose-wire seal.',
  },
  'n95-fit': {
    label: 'Headband N95 / FFP2 Respirator',
    pm25Reduction: 0.91,
    pm10Reduction: 0.95,
    note: '91% real-world PM2.5 reduction (NIOSH assigned protection factor).',
  },
};

export interface RoutineSlotConfig {
  id: string;
  label: string;
  startHour: number;
  durationHours: number;
  environment: MicroEnvironment;
  activity: ActivityLevel;
  mask: MaskGrade;
  /** 0..0.85 reduction when an indoor HEPA purifier is running in that room */
  hepaReduction: number;
}

export interface TwinScenarioInput {
  profile: FamilyMemberRole;
  /** Baseline ("Before") routine parameters */
  baseline: {
    outdoorExerciseHour: number;
    outdoorExerciseDurationHours: number;
    commuteHoursPerDay: number;
    commuteMode: 'transit-open' | 'transit-ac';
    commuteMask: MaskGrade;
    homeVentilation: 'home-open-windows' | 'home-closed-windows';
    homeHepaActive: boolean;
  };
  /** Intervention ("After") routine parameters */
  intervention: {
    outdoorExerciseHour: number;
    outdoorExerciseDurationHours: number;
    commuteHoursPerDay: number;
    commuteMode: 'transit-open' | 'transit-ac';
    commuteMask: MaskGrade;
    homeVentilation: 'home-open-windows' | 'home-closed-windows';
    homeHepaActive: boolean;
    hepaRoomEfficiency?: number;
  };
}

export interface HourlyTwinBreakdown {
  hour: number;
  label: string;
  ambientPm25: number;
  baselineEffectivePm25: number;
  interventionEffectivePm25: number;
  baselineInhaledUg: number;
  interventionInhaledUg: number;
  baselineContext: string;
  interventionContext: string;
}

export interface DigitalTwinComparisonResult {
  cityId: string;
  cityName: string;
  profile: FamilyProfileMeta;
  baselineTotalPm25Ug: number;
  interventionTotalPm25Ug: number;
  avoidedPm25Ug: number;
  reductionPct: number;
  baselineTotalPm10Ug: number;
  interventionTotalPm10Ug: number;
  baselinePeakHourlyUg: number;
  interventionPeakHourlyUg: number;
  baselineEffectiveMeanPm25: number;
  interventionEffectiveMeanPm25: number;
  /** Illustrative mass-exposure equivalent (Berkeley Earth 22 µg/m³ heuristic) */
  baselineCigaretteEquivalent: number;
  interventionCigaretteEquivalent: number;
  whoDoseMultipleBefore: number;
  whoDoseMultipleAfter: number;
  hourly: HourlyTwinBreakdown[];
  assumptions: string[];
}

function resolveHourState(
  hour: number,
  cfg: TwinScenarioInput['baseline'] | TwinScenarioInput['intervention'],
  hepaEff: number
): {
  env: MicroEnvironment;
  activity: ActivityLevel;
  mask: MaskGrade;
  purifierRed: number;
  contextLabel: string;
} {
  const exStart = ((cfg.outdoorExerciseHour % 24) + 24) % 24;
  const exDur = Math.max(0, Math.min(4, Math.round(cfg.outdoorExerciseDurationHours)));
  const isExerciseHour =
    exDur > 0 &&
    Array.from({ length: exDur }, (_, i) => (exStart + i) % 24).includes(hour);

  if (isExerciseHour) {
    return {
      env: 'outdoor-park',
      activity: 'moderate',
      mask: cfg.commuteMask === 'n95-fit' ? 'kn95-kf94' : 'none',
      purifierRed: 0,
      contextLabel: 'Outdoor Exercise / Walk',
    };
  }

  // Commute hours split between morning (8:00) and evening (18:00)
  const commuteTotal = Math.max(0, Math.min(4, Math.round(cfg.commuteHoursPerDay)));
  const morningCommuteHours = Math.ceil(commuteTotal / 2);
  const eveningCommuteHours = Math.floor(commuteTotal / 2);
  const isMorningCommute = hour >= 8 && hour < 8 + morningCommuteHours;
  const isEveningCommute = hour >= 18 && hour < 18 + eveningCommuteHours;

  if (isMorningCommute || isEveningCommute) {
    return {
      env: cfg.commuteMode,
      activity: 'light',
      mask: cfg.commuteMask,
      purifierRed: 0,
      contextLabel: cfg.commuteMode === 'transit-ac' ? 'AC Recirculated Commute' : 'Open Roadway Commute',
    };
  }

  // Sleep window: 22:00 - 06:00
  if (hour >= 22 || hour < 6) {
    return {
      env: cfg.homeVentilation,
      activity: 'sleep',
      mask: 'none',
      purifierRed: cfg.homeHepaActive ? hepaEff : 0,
      contextLabel: cfg.homeHepaActive ? 'Sleep (HEPA Sanctuary)' : 'Sleep (Unfiltered Bedroom)',
    };
  }

  // Daytime indoor window (09:00 - 17:00)
  if (hour >= 9 && hour < 17) {
    return {
      env: cfg.homeVentilation,
      activity: 'light',
      mask: 'none',
      purifierRed: cfg.homeHepaActive ? hepaEff * 0.85 : 0,
      contextLabel: cfg.homeHepaActive ? 'Indoor Daytime (HEPA Active)' : 'Indoor Daytime',
    };
  }

  return {
    env: cfg.homeVentilation,
    activity: 'rest',
    mask: 'none',
    purifierRed: cfg.homeHepaActive ? hepaEff : 0,
    contextLabel: cfg.homeHepaActive ? 'Home Evening (HEPA Active)' : 'Home Evening',
  };
}

/**
 * Deterministic 24-hour Exposure Digital Twin simulation.
 * Identical inputs always yield identical outputs to 0.1 µg precision.
 */
export function calculateExposureDigitalTwin(
  city: CityPollutionSnapshot,
  input: TwinScenarioInput
): DigitalTwinComparisonResult {
  const profile = FAMILY_PROFILES[input.profile] ?? FAMILY_PROFILES.adult;
  const hepaEff = Math.max(0, Math.min(0.85, input.intervention.hepaRoomEfficiency ?? 0.68));

  let baselineTotalPm25Ug = 0;
  let interventionTotalPm25Ug = 0;
  let baselineTotalPm10Ug = 0;
  let interventionTotalPm10Ug = 0;
  let baselinePeakHourlyUg = 0;
  let interventionPeakHourlyUg = 0;
  let baselineEffectivePm25Sum = 0;
  let interventionEffectivePm25Sum = 0;

  const hourly: HourlyTwinBreakdown[] = Array.from({ length: 24 }, (_, hour) => {
    const pt = city.hourly[hour] ?? {
      hour,
      pm25: city.pm25,
      pm10: city.pm10,
      label: `${String(hour).padStart(2, '0')}:00`,
    };

    const bState = resolveHourState(hour, input.baseline, 0.65);
    const aState = resolveHourState(hour, input.intervention, hepaEff);

    const bEnv = MICROENVIRONMENT_FACTORS[bState.env];
    const aEnv = MICROENVIRONMENT_FACTORS[aState.env];
    const bMask = MASK_EFFICIENCY[bState.mask];
    const aMask = MASK_EFFICIENCY[aState.mask];

    const bVent = profile.ventilationM3PerHour[bState.activity];
    const aVent = profile.ventilationM3PerHour[aState.activity];

    const bEffPm25 =
      pt.pm25 * bEnv.pm25Infiltration * (1 - bMask.pm25Reduction) * (1 - bState.purifierRed);
    const aEffPm25 =
      pt.pm25 * aEnv.pm25Infiltration * (1 - aMask.pm25Reduction) * (1 - aState.purifierRed);

    const bEffPm10 =
      pt.pm10 * bEnv.pm10Infiltration * (1 - bMask.pm10Reduction) * (1 - bState.purifierRed);
    const aEffPm10 =
      pt.pm10 * aEnv.pm10Infiltration * (1 - aMask.pm10Reduction) * (1 - aState.purifierRed);

    const bDosePm25 = bEffPm25 * bVent;
    const aDosePm25 = aEffPm25 * aVent;
    const bDosePm10 = bEffPm10 * bVent;
    const aDosePm10 = aEffPm10 * aVent;

    baselineTotalPm25Ug += bDosePm25;
    interventionTotalPm25Ug += aDosePm25;
    baselineTotalPm10Ug += bDosePm10;
    interventionTotalPm10Ug += aDosePm10;
    baselinePeakHourlyUg = Math.max(baselinePeakHourlyUg, bDosePm25);
    interventionPeakHourlyUg = Math.max(interventionPeakHourlyUg, aDosePm25);
    baselineEffectivePm25Sum += bEffPm25;
    interventionEffectivePm25Sum += aEffPm25;

    return {
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      ambientPm25: Number(pt.pm25.toFixed(1)),
      baselineEffectivePm25: Number(bEffPm25.toFixed(1)),
      interventionEffectivePm25: Number(aEffPm25.toFixed(1)),
      baselineInhaledUg: Number(bDosePm25.toFixed(1)),
      interventionInhaledUg: Number(aDosePm25.toFixed(1)),
      baselineContext: bState.contextLabel,
      interventionContext: aState.contextLabel,
    };
  });

  const bTotal = Number(baselineTotalPm25Ug.toFixed(1));
  const aTotal = Number(interventionTotalPm25Ug.toFixed(1));
  const avoided = Number(Math.max(0, bTotal - aTotal).toFixed(1));
  const reductionPct = bTotal > 0 ? Number((((bTotal - aTotal) / bTotal) * 100).toFixed(1)) : 0;

  const bMeanEff = Number((baselineEffectivePm25Sum / 24).toFixed(1));
  const aMeanEff = Number((interventionEffectivePm25Sum / 24).toFixed(1));

  return {
    cityId: city.id,
    cityName: city.name,
    profile,
    baselineTotalPm25Ug: bTotal,
    interventionTotalPm25Ug: aTotal,
    avoidedPm25Ug: avoided,
    reductionPct,
    baselineTotalPm10Ug: Number(baselineTotalPm10Ug.toFixed(1)),
    interventionTotalPm10Ug: Number(interventionTotalPm10Ug.toFixed(1)),
    baselinePeakHourlyUg: Number(baselinePeakHourlyUg.toFixed(1)),
    interventionPeakHourlyUg: Number(interventionPeakHourlyUg.toFixed(1)),
    baselineEffectiveMeanPm25: bMeanEff,
    interventionEffectiveMeanPm25: aMeanEff,
    baselineCigaretteEquivalent: Number((bMeanEff / 22).toFixed(2)),
    interventionCigaretteEquivalent: Number((aMeanEff / 22).toFixed(2)),
    whoDoseMultipleBefore: Number((bTotal / profile.whoReferenceDoseUgPerDay).toFixed(2)),
    whoDoseMultipleAfter: Number((aTotal / profile.whoReferenceDoseUgPerDay).toFixed(2)),
    hourly,
    assumptions: [
      `Ambient hourly PM2.5 and PM10 curve anchored to ${city.name} (${city.source.label}).`,
      `Age/role inhalation rates (${profile.label}, ${profile.ageRange}): sleep ${profile.ventilationM3PerHour.sleep} m³/h, light ${profile.ventilationM3PerHour.light} m³/h, moderate exercise ${profile.ventilationM3PerHour.moderate} m³/h (US EPA Exposure Factors Handbook Ch. 6).`,
      `Microenvironment penetration factors (F_inf): open windows 0.82, closed windows 0.52, open transit 1.10, AC recirculated transit 0.42 (Chen & Zhao 2011).`,
      `Respirator fit-adjusted efficiency: ${MASK_EFFICIENCY[input.intervention.commuteMask].label} (${Math.round(MASK_EFFICIENCY[input.intervention.commuteMask].pm25Reduction * 100)}% PM2.5 capture).`,
      `Indoor HEPA filtration assumes ${Math.round(hepaEff * 100)}% steady-state room PM2.5 removal when active.`,
      `Cigarette mass-equivalence uses Berkeley Earth's 22 µg/m³ 24-hour average heuristic for illustrative comparison only (not a clinical risk metric).`,
    ],
  };
}
