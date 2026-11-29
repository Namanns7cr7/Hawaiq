/**
 * HawaIQ Exposure Digital Twin — Deterministic Respiratory Dosimetry Engine
 *
 * Computes reproducible, transparent before-and-after inhaled PM2.5 and PM10
 * dose comparisons across a 24-hour routine, while explicitly separating
 * personal pollution exposure (µg inhaled PM2.5) from transport carbon emissions (g CO₂e).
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
  | 'private-car-open'
  | 'transit-ac'
  | 'metro-rail'
  | 'walk-cycle'
  | 'home-open-windows'
  | 'home-closed-windows'
  | 'school-classroom'
  | 'office-hvac';

export type CommuteModeId =
  | 'transit-open'
  | 'private-car-open'
  | 'transit-ac'
  | 'metro-rail'
  | 'walk-cycle';

export type ExerciseMode = 'outdoor' | 'indoor';

export type MaskGrade = 'none' | 'cloth-surgical' | 'kn95-kf94' | 'n95-fit';

export interface FamilyProfileMeta {
  role: FamilyMemberRole;
  label: string;
  ageRange: string;
  description: string;
  ventilationM3PerHour: Record<ActivityLevel, number>;
  whoReferenceDoseUgPerDay: number;
}

export const FAMILY_PROFILES: Record<FamilyMemberRole, FamilyProfileMeta> = {
  toddler: {
    role: 'toddler',
    label: 'Young Child',
    ageRange: '1–5 yrs',
    description: 'Higher breathing volume per kg of body mass and developing airways.',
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
    description: 'Outdoor sports, school commutes, and playground hours.',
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
    label: 'Adult',
    ageRange: '18–60 yrs',
    description: 'Commuting hours combined with indoor home or office routines.',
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
    label: 'Older Adult',
    ageRange: '65+ yrs',
    description: 'Sensitive cardiovascular and lung reserve; timing morning walks matters.',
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
    label: 'Sensitive Airways / Asthma',
    ageRange: 'Any age',
    description: 'Airways that react quickly to sharp PM2.5 and traffic NO2 spikes.',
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
    label: 'Pregnant Adult',
    ageRange: 'Adult (+20% breathing)',
    description: 'Higher resting breathing rate increases total daily particulate uptake.',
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

export const MICROENVIRONMENT_FACTORS: Record<
  MicroEnvironment,
  {
    label: string;
    pm25Infiltration: number;
    pm10Infiltration: number;
    co2GramsPerKm?: number;
    defaultActivity?: ActivityLevel;
    note: string;
  }
> = {
  'outdoor-street': {
    label: 'Outdoor Street / Traffic Corridor',
    pm25Infiltration: 1.15,
    pm10Infiltration: 1.25,
    note: '1.15× urban background due to roadside exhaust and road dust.',
  },
  'outdoor-park': {
    label: 'Outdoor Park / Open Air',
    pm25Infiltration: 0.9,
    pm10Infiltration: 0.85,
    note: '0.90× urban background away from main arterial traffic.',
  },
  'transit-open': {
    label: 'Open Transit (Bus / Auto / Two-Wheeler)',
    pm25Infiltration: 1.1,
    pm10Infiltration: 1.18,
    co2GramsPerKm: 68,
    defaultActivity: 'light',
    note: '1.10× ambient in roadway plume without cabin filtration.',
  },
  'private-car-open': {
    label: 'Private Car (Windows Open)',
    pm25Infiltration: 1.05,
    pm10Infiltration: 1.12,
    co2GramsPerKm: 170,
    defaultActivity: 'light',
    note: '1.05× roadway exposure with high tailpipe carbon emissions.',
  },
  'transit-ac': {
    label: 'Private Car (AC Recirculate)',
    pm25Infiltration: 0.42,
    pm10Infiltration: 0.35,
    co2GramsPerKm: 185,
    defaultActivity: 'light',
    note: 'Lower cabin PM2.5 (0.42×) when recirculated, but high tailpipe CO2 (~185 g/km).',
  },
  'metro-rail': {
    label: 'Enclosed Metro / Rail',
    pm25Infiltration: 0.38,
    pm10Infiltration: 0.32,
    co2GramsPerKm: 28,
    defaultActivity: 'light',
    note: 'Filtered enclosed transit (0.38× ambient PM2.5) and low per-passenger carbon (~28 g/km).',
  },
  'walk-cycle': {
    label: 'Cycling / Walking Along Road',
    pm25Infiltration: 1.0,
    pm10Infiltration: 1.05,
    co2GramsPerKm: 0,
    defaultActivity: 'moderate',
    note: '0 g CO2/km, but higher breathing rate raises personal PM2.5 dose when unmasked.',
  },
  'home-open-windows': {
    label: 'Home (Windows Open)',
    pm25Infiltration: 0.82,
    pm10Infiltration: 0.72,
    note: '0.82× ambient penetration through open windows.',
  },
  'home-closed-windows': {
    label: 'Home (Windows Closed)',
    pm25Infiltration: 0.52,
    pm10Infiltration: 0.38,
    note: '0.52× ambient infiltration across standard residential walls and windows.',
  },
  'school-classroom': {
    label: 'School Classroom',
    pm25Infiltration: 0.58,
    pm10Infiltration: 0.45,
    note: '0.58× ambient typical classroom infiltration.',
  },
  'office-hvac': {
    label: 'Office (Central HVAC)',
    pm25Infiltration: 0.32,
    pm10Infiltration: 0.22,
    note: '0.32× ambient behind central building filtration.',
  },
};

export const MASK_EFFICIENCY: Record<
  MaskGrade,
  { label: string; pm25Reduction: number; pm10Reduction: number; note: string }
> = {
  none: {
    label: 'No Mask',
    pm25Reduction: 0,
    pm10Reduction: 0,
    note: '0% particulate filtration.',
  },
  'cloth-surgical': {
    label: 'Cloth / Loose Surgical Mask',
    pm25Reduction: 0.32,
    pm10Reduction: 0.48,
    note: '32% estimated PM2.5 reduction due to edge leakage.',
  },
  'kn95-kf94': {
    label: 'KN95 / KF94 Mask',
    pm25Reduction: 0.78,
    pm10Reduction: 0.86,
    note: '78% estimated PM2.5 reduction with snug nose-clip fit.',
  },
  'n95-fit': {
    label: 'Headband N95 / FFP2 Respirator',
    pm25Reduction: 0.91,
    pm10Reduction: 0.95,
    note: '91% estimated PM2.5 reduction (NIOSH assigned protection factor).',
  },
};

export interface TwinRoutineConfig {
  outdoorExerciseHour: number;
  outdoorExerciseDurationHours: number;
  exerciseMode?: ExerciseMode;
  commuteHoursPerDay: number;
  commuteMode: CommuteModeId;
  commuteMask: MaskGrade;
  homeVentilation: 'home-open-windows' | 'home-closed-windows';
  homeHepaActive: boolean;
  hepaRoomEfficiency?: number;
}

export interface TwinScenarioInput {
  profile: FamilyMemberRole;
  baseline: TwinRoutineConfig;
  intervention: TwinRoutineConfig;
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
  baselineCo2GramsPerDay: number;
  interventionCo2GramsPerDay: number;
  baselineCigaretteEquivalent: number;
  interventionCigaretteEquivalent: number;
  whoDoseMultipleBefore: number;
  whoDoseMultipleAfter: number;
  hourly: HourlyTwinBreakdown[];
  assumptions: string[];
}

function resolveHourState(
  hour: number,
  cfg: TwinRoutineConfig,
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
    if (cfg.exerciseMode === 'indoor') {
      return {
        env: cfg.homeVentilation,
        activity: 'moderate',
        mask: 'none',
        purifierRed: cfg.homeHepaActive ? hepaEff : 0,
        contextLabel: cfg.homeHepaActive
          ? 'Indoor Exercise (Filtered Room)'
          : 'Indoor Exercise (Unfiltered Room)',
      };
    }
    return {
      env: 'outdoor-park',
      activity: 'moderate',
      mask: cfg.commuteMask === 'n95-fit' ? 'kn95-kf94' : 'none',
      purifierRed: 0,
      contextLabel: 'Outdoor Exercise',
    };
  }

  const commuteTotal = Math.max(0, Math.min(4, Math.round(cfg.commuteHoursPerDay)));
  const morningCommuteHours = Math.ceil(commuteTotal / 2);
  const eveningCommuteHours = Math.floor(commuteTotal / 2);
  const isMorningCommute = hour >= 8 && hour < 8 + morningCommuteHours;
  const isEveningCommute = hour >= 18 && hour < 18 + eveningCommuteHours;

  if (isMorningCommute || isEveningCommute) {
    const meta = MICROENVIRONMENT_FACTORS[cfg.commuteMode];
    return {
      env: cfg.commuteMode,
      activity: meta.defaultActivity ?? 'light',
      mask: cfg.commuteMask,
      purifierRed: 0,
      contextLabel: meta.label,
    };
  }

  if (hour >= 22 || hour < 6) {
    return {
      env: cfg.homeVentilation,
      activity: 'sleep',
      mask: 'none',
      purifierRed: cfg.homeHepaActive ? hepaEff : 0,
      contextLabel: cfg.homeHepaActive ? 'Sleep (HEPA Active)' : 'Sleep (No Purifier)',
    };
  }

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
 * Deterministic 24-hour Exposure Digital Twin calculation.
 */
export function calculateExposureDigitalTwin(
  city: CityPollutionSnapshot,
  input: TwinScenarioInput
): DigitalTwinComparisonResult {
  const profile = FAMILY_PROFILES[input.profile] ?? FAMILY_PROFILES.adult;
  const hepaEff = Math.max(0, Math.min(0.85, input.intervention.hepaRoomEfficiency ?? 0.68));
  const baselineHepaEff = Math.max(0, Math.min(0.85, input.baseline.hepaRoomEfficiency ?? 0.65));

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

    const bState = resolveHourState(hour, input.baseline, baselineHepaEff);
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

  // Separate commute CO2 emissions estimate (assumes 16 km/h urban commute speed)
  const bKm = Math.max(0, Math.min(4, input.baseline.commuteHoursPerDay)) * 16;
  const aKm = Math.max(0, Math.min(4, input.intervention.commuteHoursPerDay)) * 16;
  const bCo2PerKm = MICROENVIRONMENT_FACTORS[input.baseline.commuteMode]?.co2GramsPerKm ?? 0;
  const aCo2PerKm = MICROENVIRONMENT_FACTORS[input.intervention.commuteMode]?.co2GramsPerKm ?? 0;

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
    baselineCo2GramsPerDay: Math.round(bKm * bCo2PerKm),
    interventionCo2GramsPerDay: Math.round(aKm * aCo2PerKm),
    baselineCigaretteEquivalent: Number((bMeanEff / 22).toFixed(2)),
    interventionCigaretteEquivalent: Number((aMeanEff / 22).toFixed(2)),
    whoDoseMultipleBefore: Number((bTotal / profile.whoReferenceDoseUgPerDay).toFixed(2)),
    whoDoseMultipleAfter: Number((aTotal / profile.whoReferenceDoseUgPerDay).toFixed(2)),
    hourly,
    assumptions: [
      `Ambient hourly PM2.5 & PM10 profile from ${city.name} (${city.source.label}).`,
      `Breathing rates for ${profile.label} (${profile.ageRange}): sleep ${profile.ventilationM3PerHour.sleep} m³/h, light ${profile.ventilationM3PerHour.light} m³/h, moderate exercise ${profile.ventilationM3PerHour.moderate} m³/h (US EPA Exposure Factors Handbook Ch. 6).`,
      `Microenvironment infiltration factors: open windows 0.82×, closed windows 0.52×, open roadway 1.10×, private car AC recirculate 0.42×, enclosed metro 0.38× (Chen & Zhao 2011).`,
      `Mask protection: ${MASK_EFFICIENCY[input.intervention.commuteMask].label} (${Math.round(MASK_EFFICIENCY[input.intervention.commuteMask].pm25Reduction * 100)}% PM2.5 capture).`,
      `Personal exposure (µg PM2.5 inhaled) and transport carbon (g CO2e) are modeled separately: low-carbon outdoor cycling/walking still incurs roadway PM2.5 exposure if unmasked.`,
    ],
  };
}
