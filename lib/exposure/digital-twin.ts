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

interface HourState {
  env: MicroEnvironment;
  activity: ActivityLevel;
  mask: MaskGrade;
  /** Fractional PM reduction from a running room purifier (0 = none). */
  purifierRed: number;
  contextLabel: string;
}

/** An at-home period: activity level, purifier duty factor, and [filtered, unfiltered] labels. */
interface HomePeriod {
  activity: ActivityLevel;
  purifierDuty: number;
  labels: readonly [withHepa: string, withoutHepa: string];
}

const INDOOR_EXERCISE: HomePeriod = {
  activity: 'moderate',
  purifierDuty: 1,
  labels: ['Indoor Exercise (Filtered Room)', 'Indoor Exercise (Unfiltered Room)'],
};
const SLEEP: HomePeriod = { activity: 'sleep', purifierDuty: 1, labels: ['Sleep (HEPA Active)', 'Sleep (No Purifier)'] };
/** Daytime purifiers run less (doors opening, people moving), so only 85% duty. */
const DAYTIME: HomePeriod = {
  activity: 'light',
  purifierDuty: 0.85,
  labels: ['Indoor Daytime (HEPA Active)', 'Indoor Daytime'],
};
const EVENING: HomePeriod = { activity: 'rest', purifierDuty: 1, labels: ['Home Evening (HEPA Active)', 'Home Evening'] };

const MORNING_COMMUTE_START = 8;
const EVENING_COMMUTE_START = 18;
const MAX_SCHEDULED_HOURS = 4;

function clampScheduledHours(hours: number): number {
  return Math.max(0, Math.min(MAX_SCHEDULED_HOURS, Math.round(hours)));
}

function isExerciseHour(hour: number, cfg: TwinRoutineConfig): boolean {
  const start = ((cfg.outdoorExerciseHour % 24) + 24) % 24;
  const duration = clampScheduledHours(cfg.outdoorExerciseDurationHours);
  return Array.from({ length: duration }, (_, i) => (start + i) % 24).includes(hour);
}

/** Commute time is split between a morning leg (rounded up) and an evening leg. */
function isCommuteHour(hour: number, cfg: TwinRoutineConfig): boolean {
  const total = clampScheduledHours(cfg.commuteHoursPerDay);
  const inLeg = (start: number, length: number) => hour >= start && hour < start + length;
  return inLeg(MORNING_COMMUTE_START, Math.ceil(total / 2)) || inLeg(EVENING_COMMUTE_START, Math.floor(total / 2));
}

function homePeriodFor(hour: number): HomePeriod {
  if (hour >= 22 || hour < 6) return SLEEP;
  if (hour >= 9 && hour < 17) return DAYTIME;
  return EVENING;
}

function homeState(period: HomePeriod, cfg: TwinRoutineConfig, hepaEff: number): HourState {
  const [withHepa, withoutHepa] = period.labels;
  return {
    env: cfg.homeVentilation,
    activity: period.activity,
    mask: 'none',
    purifierRed: cfg.homeHepaActive ? hepaEff * period.purifierDuty : 0,
    contextLabel: cfg.homeHepaActive ? withHepa : withoutHepa,
  };
}

/** Where the person is, how hard they breathe, and what protects them during `hour`. */
function resolveHourState(hour: number, cfg: TwinRoutineConfig, hepaEff: number): HourState {
  if (isExerciseHour(hour, cfg)) {
    if (cfg.exerciseMode === 'indoor') return homeState(INDOOR_EXERCISE, cfg, hepaEff);
    return {
      env: 'outdoor-park',
      activity: 'moderate',
      // A fitted N95 is uncomfortable during exercise; assume a KN95 is worn instead.
      mask: cfg.commuteMask === 'n95-fit' ? 'kn95-kf94' : 'none',
      purifierRed: 0,
      contextLabel: 'Outdoor Exercise',
    };
  }

  if (isCommuteHour(hour, cfg)) {
    const meta = MICROENVIRONMENT_FACTORS[cfg.commuteMode];
    return {
      env: cfg.commuteMode,
      activity: meta.defaultActivity ?? 'light',
      mask: cfg.commuteMask,
      purifierRed: 0,
      contextLabel: meta.label,
    };
  }

  return homeState(homePeriodFor(hour), cfg, hepaEff);
}

interface HourDose {
  effPm25: number;
  effPm10: number;
  dosePm25: number;
  dosePm10: number;
}

/** Effective concentration = ambient × infiltration × (1 − mask) × (1 − purifier); dose = concentration × breathing rate. */
function hourDose(
  ambient: { pm25: number; pm10: number },
  state: HourState,
  profile: FamilyProfileMeta
): HourDose {
  const env = MICROENVIRONMENT_FACTORS[state.env];
  const mask = MASK_EFFICIENCY[state.mask];
  const ventilation = profile.ventilationM3PerHour[state.activity];
  const effPm25 = ambient.pm25 * env.pm25Infiltration * (1 - mask.pm25Reduction) * (1 - state.purifierRed);
  const effPm10 = ambient.pm10 * env.pm10Infiltration * (1 - mask.pm10Reduction) * (1 - state.purifierRed);
  return { effPm25, effPm10, dosePm25: effPm25 * ventilation, dosePm10: effPm10 * ventilation };
}

/** Running 24-hour totals for one scenario. */
class DoseAccumulator {
  totalPm25 = 0;
  totalPm10 = 0;
  peakHourlyPm25 = 0;
  effectivePm25Sum = 0;

  add(dose: HourDose): void {
    this.totalPm25 += dose.dosePm25;
    this.totalPm10 += dose.dosePm10;
    this.peakHourlyPm25 = Math.max(this.peakHourlyPm25, dose.dosePm25);
    this.effectivePm25Sum += dose.effPm25;
  }
}

const round1 = (value: number): number => Number(value.toFixed(1));
const round2 = (value: number): number => Number(value.toFixed(2));
const clampHepa = (value: number): number => Math.max(0, Math.min(0.85, value));

/** Urban commute speed used to convert commute hours into km for CO₂ estimates. */
const COMMUTE_KM_PER_HOUR = 16;
/** Berkeley Earth rule of thumb: 22 µg/m³ PM2.5 for 24 h ≈ one cigarette. */
const PM25_PER_CIGARETTE = 22;

function commuteCo2GramsPerDay(cfg: TwinRoutineConfig): number {
  const km = Math.max(0, Math.min(MAX_SCHEDULED_HOURS, cfg.commuteHoursPerDay)) * COMMUTE_KM_PER_HOUR;
  // Optional chain kept as a runtime guard against unvalidated commute ids.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  return Math.round(km * (MICROENVIRONMENT_FACTORS[cfg.commuteMode]?.co2GramsPerKm ?? 0));
}

/**
 * Deterministic 24-hour Exposure Digital Twin calculation.
 */
export function calculateExposureDigitalTwin(
  city: CityPollutionSnapshot,
  input: TwinScenarioInput
): DigitalTwinComparisonResult {
  // Runtime guard for unvalidated profile ids.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  const profile = FAMILY_PROFILES[input.profile] ?? FAMILY_PROFILES.adult;
  const hepaEff = clampHepa(input.intervention.hepaRoomEfficiency ?? 0.68);
  const baselineHepaEff = clampHepa(input.baseline.hepaRoomEfficiency ?? 0.65);
  const baselineAcc = new DoseAccumulator();
  const interventionAcc = new DoseAccumulator();

  const hourly: HourlyTwinBreakdown[] = Array.from({ length: 24 }, (_, hour) => {
    const pt = city.hourly[hour] ?? { pm25: city.pm25, pm10: city.pm10 };
    const bState = resolveHourState(hour, input.baseline, baselineHepaEff);
    const aState = resolveHourState(hour, input.intervention, hepaEff);
    const bDose = hourDose(pt, bState, profile);
    const aDose = hourDose(pt, aState, profile);
    baselineAcc.add(bDose);
    interventionAcc.add(aDose);

    return {
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      ambientPm25: round1(pt.pm25),
      baselineEffectivePm25: round1(bDose.effPm25),
      interventionEffectivePm25: round1(aDose.effPm25),
      baselineInhaledUg: round1(bDose.dosePm25),
      interventionInhaledUg: round1(aDose.dosePm25),
      baselineContext: bState.contextLabel,
      interventionContext: aState.contextLabel,
    };
  });

  const bTotal = round1(baselineAcc.totalPm25);
  const aTotal = round1(interventionAcc.totalPm25);
  const reductionPct = bTotal > 0 ? round1(((bTotal - aTotal) / bTotal) * 100) : 0;
  const bMeanEff = round1(baselineAcc.effectivePm25Sum / 24);
  const aMeanEff = round1(interventionAcc.effectivePm25Sum / 24);
  const interventionMask = MASK_EFFICIENCY[input.intervention.commuteMask];

  return {
    cityId: city.id,
    cityName: city.name,
    profile,
    baselineTotalPm25Ug: bTotal,
    interventionTotalPm25Ug: aTotal,
    avoidedPm25Ug: round1(Math.max(0, bTotal - aTotal)),
    reductionPct,
    baselineTotalPm10Ug: round1(baselineAcc.totalPm10),
    interventionTotalPm10Ug: round1(interventionAcc.totalPm10),
    baselinePeakHourlyUg: round1(baselineAcc.peakHourlyPm25),
    interventionPeakHourlyUg: round1(interventionAcc.peakHourlyPm25),
    baselineEffectiveMeanPm25: bMeanEff,
    interventionEffectiveMeanPm25: aMeanEff,
    baselineCo2GramsPerDay: commuteCo2GramsPerDay(input.baseline),
    interventionCo2GramsPerDay: commuteCo2GramsPerDay(input.intervention),
    baselineCigaretteEquivalent: round2(bMeanEff / PM25_PER_CIGARETTE),
    interventionCigaretteEquivalent: round2(aMeanEff / PM25_PER_CIGARETTE),
    whoDoseMultipleBefore: round2(bTotal / profile.whoReferenceDoseUgPerDay),
    whoDoseMultipleAfter: round2(aTotal / profile.whoReferenceDoseUgPerDay),
    hourly,
    assumptions: [
      `Ambient hourly PM2.5 & PM10 profile from ${city.name} (${city.source.label}).`,
      `Breathing rates for ${profile.label} (${profile.ageRange}): sleep ${profile.ventilationM3PerHour.sleep} m³/h, light ${profile.ventilationM3PerHour.light} m³/h, moderate exercise ${profile.ventilationM3PerHour.moderate} m³/h (US EPA Exposure Factors Handbook Ch. 6).`,
      `Microenvironment infiltration factors: open windows 0.82×, closed windows 0.52×, open roadway 1.10×, private car AC recirculate 0.42×, enclosed metro 0.38× (Chen & Zhao 2011).`,
      `Mask protection: ${interventionMask.label} (${Math.round(interventionMask.pm25Reduction * 100)}% PM2.5 capture).`,
      `Personal exposure (µg PM2.5 inhaled) and transport carbon (g CO2e) are modeled separately: low-carbon outdoor cycling/walking still incurs roadway PM2.5 exposure if unmasked.`,
    ],
  };
}
