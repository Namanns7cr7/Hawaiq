/**
 * HawaIQ Daily Routine Planner Engine
 *
 * Builds personalized, chronologically sorted daily schedules grounded in:
 *  - The selected city's 24-hour PM2.5, PM10, NO2, O3, and boundary-layer forecast
 *  - Household profiles (Young Child, School-Age Child, Adult, Older Adult, Sensitive Airways, Pregnant Adult)
 *  - Practical constraints: school run, commute timing, exercise hour, and monthly budget (₹0 to ₹15,000+)
 */

import {
  findPeakHazardWindow,
  findSafestDaylightWindow,
  getAqiBand,
  whoPm25Multiple,
  type DaylightWindowSummary,
  type PeakHazardSummary,
} from '@/lib/aqi/epa';
import { callGroundedGeminiJson } from '@/lib/ai/gemini-client';
import type { CityPollutionSnapshot, HourlyAqiPoint } from '@/lib/aqi/types';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  calculateExposureDigitalTwin,
  type CommuteModeId,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';
import { isRecord } from '@/lib/validation/guards';

export interface RoutinePlannerInput {
  cityId: string;
  members: FamilyMemberRole[];
  constraints: {
    schoolRun: boolean;
    officeCommute: boolean;
    commuteMode: CommuteModeId;
    outdoorExerciseMinutes: number;
    hasHepaPurifier: boolean;
    availableMask: MaskGrade;
    naturalVentilationPreferred: boolean;
    monthlyBudgetInr?: '0' | '500' | '3500' | '15000';
    morningRunHour?: number;
    commuteHour?: number;
    childrenCount?: number;
  };
}

export interface RoutineTimeBlock {
  id: string;
  timeWindow: string;
  hourStart: number;
  hourEnd: number;
  title: string;
  targetMembers: FamilyMemberRole[];
  targetMemberLabels: string[];
  forecastAqi: number;
  forecastPm25: number;
  forecastBandLabel: string;
  forecastBandColor: string;
  locationAction:
    | 'Indoors · Windows Closed'
    | 'Cleanest Daylight Window'
    | 'Protected Commute'
    | 'Brief Ventilation Window';
  maskRecommendation: string;
  rationale: string;
}

export interface MemberSpecificDirective {
  role: FamilyMemberRole;
  label: string;
  ageRange: string;
  maxRecommendedOutdoorMinutes: number;
  recommendedMask: string;
  bestOutdoorWindow: string;
  estimatedBaselineDoseUg: number;
  estimatedPlannedDoseUg: number;
  estimatedReductionPct: number;
  keyDirective: string;
}

export interface FamilyRoutinePlan {
  cityId: string;
  cityName: string;
  country: string;
  generatedAt: string;
  modelEngine: 'gemini-vertex-grounded' | 'hawaiq-deterministic-planner';
  currentAqi: number;
  currentPm25: number;
  currentPm10: number;
  whoMultiple: number;
  safestDaylightWindow: {
    startLabel: string;
    endLabel: string;
    meanAqi: number;
    meanPm25: number;
    boundaryLayerMeters: number;
  };
  peakHazardWindow: {
    startLabel: string;
    endLabel: string;
    peakAqi: number;
    peakPm25: number;
  };
  ventilationWindow: {
    recommended: boolean;
    windowLabel: string;
    durationMinutes: number;
    instruction: string;
  };
  summaryHeadline: string;
  summaryNarrative: string;
  scheduleBlocks: RoutineTimeBlock[];
  memberDirectives: MemberSpecificDirective[];
  groundingCitations: string[];
}

type BudgetBand = NonNullable<RoutinePlannerInput['constraints']['monthlyBudgetInr']>;
type MaskMeta = (typeof MASK_EFFICIENCY)[MaskGrade];
type PlannerConstraints = RoutinePlannerInput['constraints'];

const DEFAULT_MEMBERS: FamilyMemberRole[] = ['adult', 'child'];
const VULNERABLE_ROLES: readonly FamilyMemberRole[] = ['toddler', 'child', 'senior', 'asthmatic', 'pregnant'];
const HIGH_SENSITIVITY_ROLES: readonly FamilyMemberRole[] = ['toddler', 'asthmatic', 'pregnant', 'senior'];

/**
 * Recommended outdoor minutes by the cleanest window's mean AQI.
 * Rows are checked in order; the last row applies above 150.
 */
const OUTDOOR_MINUTE_LIMITS: readonly { maxAqi: number; sensitive: number; standard: number }[] = [
  { maxAqi: 50, sensitive: 120, standard: 120 },
  { maxAqi: 100, sensitive: 45, standard: 90 },
  { maxAqi: 150, sensitive: 20, standard: 45 },
  { maxAqi: Infinity, sensitive: 0, standard: 20 },
];

/** Context shared by every per-member and per-block calculation in one plan. */
interface PlanContext {
  city: CityPollutionSnapshot;
  constraints: PlannerConstraints;
  members: FamilyMemberRole[];
  bestWin: DaylightWindowSummary;
  worstWin: PeakHazardSummary;
  budget: BudgetBand;
  isLowBudget: boolean;
  effectiveHepa: boolean;
  runHour: number;
  commuteHour: number;
  childrenCount: number;
  maskMeta: MaskMeta;
}

/** Format an hour as a zero-padded "HH:00" clock label. */
function hh(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function sliceMean(hourly: HourlyAqiPoint[], start: number, end: number): { aqi: number; pm25: number } {
  const pts: HourlyAqiPoint[] = [];
  for (let h = start; h < end; h++) {
    const pt = hourly[((h % 24) + 24) % 24];
    if (pt) pts.push(pt);
  }
  if (pts.length === 0) return { aqi: 50, pm25: 12 };
  const aqi = Math.round(pts.reduce((s, p) => s + p.aqi, 0) / pts.length);
  const pm25 = Number((pts.reduce((s, p) => s + p.pm25, 0) / pts.length).toFixed(1));
  return { aqi, pm25 };
}

function cleanWindowLabelForHour(hour: number): string {
  if (hour < 12) return 'Morning Clean-Air Window (Lowest Forecast PM2.5)';
  if (hour < 15) return 'Midday Clean-Air Window (Solar Mixing Trough)';
  return 'Afternoon Clean-Air Window (Lowest Forecast PM2.5)';
}

function isEnclosedTransit(mode: CommuteModeId): boolean {
  return mode === 'transit-ac' || mode === 'metro-rail';
}

export function maxOutdoorMinutes(cleanWindowAqi: number, isHighSensitivity: boolean): number {
  const row =
    OUTDOOR_MINUTE_LIMITS.find((r) => cleanWindowAqi <= r.maxAqi) ??
    OUTDOOR_MINUTE_LIMITS[OUTDOOR_MINUTE_LIMITS.length - 1];
  return isHighSensitivity ? row.sensitive : row.standard;
}

function recommendedMaskFor(role: FamilyMemberRole, ctx: PlanContext): string {
  if (ctx.bestWin.meanAqi <= 50) return 'No mask needed in clean hours';
  if (role === 'toddler') return 'Keep indoors away from busy roads';
  if (ctx.budget === '0') return 'Time trips to lower-PM2.5 hours; avoid roadside queues';
  if (ctx.budget === '500') return 'Reusable KN95/N95 mask (~₹150–₹300) for outdoor commute';
  return ctx.maskMeta.label;
}

function adultDirective(ctx: PlanContext): string {
  const { budget, runHour, commuteHour, bestWin, maskMeta } = ctx;
  if (budget === '500') {
    return `On a ₹500/month budget, swap the ${hh(runHour)} outdoor run for indoor cardio when AQI is severe, wear a ₹150–₹300 N95/KN95 for your ${hh(commuteHour)} commute, and seal bedroom window gaps with cloth/tape.`;
  }
  if (budget === '0') {
    return `Without spending money: move your ${hh(runHour)} run indoors or to ${hh(bestWin.startHour)}, close street windows during peak hours, and damp-mop instead of dry sweeping.`;
  }
  return `Move your ${hh(runHour)} outdoor workout indoors or to ${hh(bestWin.startHour)} (${bestWin.meanPm25} µg/m³), and use ${maskMeta.label} during the ${hh(commuteHour)} commute.`;
}

const KEY_DIRECTIVES: Record<FamilyMemberRole, (ctx: PlanContext) => string> = {
  toddler: ({ bestWin, city, runHour, effectiveHepa }) =>
    bestWin.meanAqi > 100
      ? `Keep playtime indoors with windows facing traffic closed${effectiveHepa ? ' and room purifier running' : ''}. Skip early morning walks when PM2.5 is ${city.hourly[runHour]?.pm25 ?? city.pm25} µg/m³.`
      : `Take short stroller walks between ${hh(bestWin.startHour)}–${hh(bestWin.endHour)} when PM2.5 dips to ${bestWin.meanPm25} µg/m³.`,
  child: ({ bestWin, city, constraints, maskMeta }) =>
    constraints.schoolRun
      ? `For the morning school run (forecast ${city.hourly[8]?.pm25 ?? city.pm25} µg/m³), use enclosed transit or a snug ${maskMeta.label}. Shift outdoor sports to indoor gyms when AQI exceeds 150, or to ${hh(bestWin.startHour)}–${hh(bestWin.endHour)}.`
      : `Schedule outdoor play near ${hh(bestWin.startHour)} (${bestWin.meanPm25} µg/m³, AQI ${bestWin.meanAqi}) when air mixing is highest.`,
  senior: ({ bestWin, city }) =>
    `Skip early dawn walks (surface air inversion holds PM2.5 near ${city.hourly[6]?.pm25 ?? city.pm25} µg/m³). Choose the ${hh(bestWin.startHour)}–${hh(bestWin.endHour)} solar mixing trough (${bestWin.meanPm25} µg/m³) or gentle indoor stretching.`,
  asthmatic: ({ worstWin }) =>
    `Keep your prescribed reliever inhaler handy and avoid unfiltered traffic plumes (${worstWin.peakPm25} µg/m³ peak). Stay indoors with sealed window gaps during peak evening hours.`,
  pregnant: ({ constraints, maskMeta }) =>
    `Higher resting breathing volume raises particulate uptake; use ${isEnclosedTransit(constraints.commuteMode) ? 'enclosed transit' : maskMeta.label} during travel and rest in a closed, clean room during evening smog.`,
  adult: adultDirective,
};

function buildMemberDirective(role: FamilyMemberRole, ctx: PlanContext): MemberSpecificDirective {
  const { city, constraints, bestWin, childrenCount } = ctx;
  const meta = FAMILY_PROFILES[role];
  const maxOutdoorMins = maxOutdoorMinutes(bestWin.meanAqi, HIGH_SENSITIVITY_ROLES.includes(role));
  const exHours = Math.max(1, Math.round(constraints.outdoorExerciseMinutes / 60));
  const commuteHoursPerDay = constraints.officeCommute || constraints.schoolRun ? 2 : 1;
  const staysIndoors = maxOutdoorMins === 0;

  const twin = calculateExposureDigitalTwin(city, {
    profile: role,
    baseline: {
      outdoorExerciseHour: ctx.runHour,
      outdoorExerciseDurationHours: exHours,
      exerciseMode: 'outdoor',
      commuteHoursPerDay,
      commuteMode: 'transit-open',
      commuteMask: 'none',
      homeVentilation: 'home-open-windows',
      homeHepaActive: false,
    },
    intervention: {
      outdoorExerciseHour: bestWin.startHour,
      outdoorExerciseDurationHours: staysIndoors ? 0 : exHours,
      exerciseMode: staysIndoors || city.aqi > 150 ? 'indoor' : 'outdoor',
      commuteHoursPerDay,
      commuteMode: constraints.commuteMode,
      commuteMask: role === 'toddler' ? 'none' : constraints.availableMask,
      homeVentilation: 'home-closed-windows',
      homeHepaActive: ctx.effectiveHepa,
    },
  });

  return {
    role,
    label: role === 'child' && childrenCount > 1 ? `${meta.label}ren (×${childrenCount})` : meta.label,
    ageRange: meta.ageRange,
    maxRecommendedOutdoorMinutes: maxOutdoorMins,
    recommendedMask: recommendedMaskFor(role, ctx),
    bestOutdoorWindow: staysIndoors
      ? 'Indoors Recommended Today'
      : `${hh(bestWin.startHour)}–${hh(bestWin.endHour)}`,
    estimatedBaselineDoseUg: twin.baselineTotalPm25Ug,
    estimatedPlannedDoseUg: twin.interventionTotalPm25Ug,
    estimatedReductionPct: twin.reductionPct,
    keyDirective: KEY_DIRECTIVES[role](ctx),
  };
}

interface BlockSpec {
  id: string;
  timeWindow: string;
  hourStart: number;
  hourEnd: number;
  title: string;
  targetMembers: FamilyMemberRole[];
  forecast: { aqi: number; pm25: number };
  locationAction: RoutineTimeBlock['locationAction'];
  maskRecommendation: string;
  rationale: string;
}

function toTimeBlock(spec: BlockSpec): RoutineTimeBlock {
  const band = getAqiBand(spec.forecast.aqi);
  return {
    id: spec.id,
    timeWindow: spec.timeWindow,
    hourStart: spec.hourStart,
    hourEnd: spec.hourEnd,
    title: spec.title,
    targetMembers: spec.targetMembers,
    targetMemberLabels: spec.targetMembers.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: spec.forecast.aqi,
    forecastPm25: spec.forecast.pm25,
    forecastBandLabel: band.shortLabel,
    forecastBandColor: band.color,
    locationAction: spec.locationAction,
    maskRecommendation: spec.maskRecommendation,
    rationale: spec.rationale,
  };
}

function isVentilationRecommended(ctx: PlanContext): boolean {
  const { bestWin, constraints } = ctx;
  return bestWin.meanPm25 <= 45 || (constraints.naturalVentilationPreferred && bestWin.meanPm25 <= 75);
}

function commuteAdvice(mode: CommuteModeId, maskLabel: string): string {
  if (mode === 'metro-rail') return 'Enclosed metro cars reduce roadside exhaust inhalation compared with open streets.';
  if (mode === 'transit-ac') return 'Keep car AC on recirculate so outside exhaust is not pulled into the cabin.';
  return `Wear a snug ${maskLabel} on open buses, bikes, or walks to cut inhaled particulates.`;
}

/** The six daily blocks, returned in chronological order. */
function buildScheduleBlocks(ctx: PlanContext): RoutineTimeBlock[] {
  const { city, members, constraints, bestWin, effectiveHepa, commuteHour, maskMeta } = ctx;
  const hasVulnerable = members.some((m) => VULNERABLE_ROLES.includes(m));
  const dawn = sliceMean(city.hourly, 6, 8);
  const commute = sliceMean(city.hourly, 8, 10);
  const midday = sliceMean(city.hourly, 12, 15);
  const evening = sliceMean(city.hourly, 18, 21);
  const overnight = sliceMean(city.hourly, 21, 24);
  const commuteMembers = members.filter((m) => m !== 'toddler');
  const activeCommuteMembers = commuteMembers.length > 0 ? commuteMembers : members;
  const ventRecommended = isVentilationRecommended(ctx);

  const specs: BlockSpec[] = [
    {
      id: 'dawn-inversion',
      timeWindow: '06:00 – 08:00',
      hourStart: 6,
      hourEnd: 8,
      title: hasVulnerable
        ? 'Early Morning Air Trap (Keep Seniors & Kids Indoors)'
        : 'Early Morning Routine (Move 7 AM Run Indoors)',
      targetMembers: members,
      forecast: dawn,
      locationAction: 'Indoors · Windows Closed',
      maskRecommendation: 'Indoors (no mask needed)',
      rationale: `Cool morning air keeps pollution near ground level (${dawn.pm25} µg/m³, AQI ${dawn.aqi}). Keep windows shut${effectiveHepa ? ' and run indoor HEPA filtration' : ' and do warm-up exercises indoors'}.`,
    },
    {
      id: 'morning-commute',
      timeWindow: '08:00 – 10:00',
      hourStart: 8,
      hourEnd: 10,
      title:
        constraints.schoolRun && members.includes('child')
          ? 'Protected School Run & Morning Commute'
          : `Morning Commute (${hh(commuteHour)} Travel)`,
      targetMembers: activeCommuteMembers,
      forecast: commute,
      locationAction: 'Protected Commute',
      maskRecommendation: commute.aqi > 80 ? maskMeta.label : 'Optional in light traffic',
      rationale: `Traffic coincides with PM2.5 around ${commute.pm25} µg/m³ (AQI ${commute.aqi}). ${commuteAdvice(constraints.commuteMode, maskMeta.label)}`,
    },
    {
      id: 'cleanest-window',
      timeWindow: `${hh(bestWin.startHour)} – ${hh(bestWin.endHour)}`,
      hourStart: bestWin.startHour,
      hourEnd: bestWin.endHour,
      title: cleanWindowLabelForHour(bestWin.startHour),
      targetMembers: members,
      forecast: { aqi: bestWin.meanAqi, pm25: bestWin.meanPm25 },
      locationAction: ventRecommended ? 'Brief Ventilation Window' : 'Cleanest Daylight Window',
      maskRecommendation: bestWin.meanAqi > 110 ? maskMeta.label : 'Light outdoor activity OK away from traffic',
      rationale: `Today's lowest forecast PM2.5 window is ${bestWin.meanPm25} µg/m³ (AQI ${bestWin.meanAqi}, mixing height ~${bestWin.boundaryLayerMeters}m). Best slot for short essential errands or brief walks.`,
    },
    {
      id: 'midday-indoor',
      timeWindow: '12:00 – 15:00',
      hourStart: 12,
      hourEnd: 15,
      title: 'Midday Indoor Focus & Kitchen Ventilation',
      targetMembers: members,
      forecast: midday,
      locationAction: 'Indoors · Windows Closed',
      maskRecommendation: 'Indoors',
      rationale: `Ambient PM2.5 averages ${midday.pm25} µg/m³. Use kitchen exhaust fans or cover pans while cooking so indoor smoke does not build up.`,
    },
    {
      id: 'evening-seal',
      timeWindow: '18:00 – 21:00',
      hourStart: 18,
      hourEnd: 21,
      title: 'Evening Smog Buildup — Close Windows Before Sunset',
      targetMembers: members,
      forecast: evening,
      locationAction: 'Protected Commute',
      maskRecommendation: evening.aqi > 85 ? maskMeta.label : 'Standard evening precautions',
      rationale: `As temperatures drop after sunset, evening traffic emissions accumulate toward ${evening.pm25} µg/m³ (AQI ${evening.aqi}). Close street-facing windows before 17:45.`,
    },
    {
      id: 'overnight-sanctuary',
      timeWindow: '21:00 – 06:00',
      hourStart: 21,
      hourEnd: 24,
      title: 'Overnight Recovery (8 Hours Clean Sleep Air)',
      targetMembers: members,
      forecast: overnight,
      locationAction: 'Indoors · Windows Closed',
      maskRecommendation: 'Sleep Indoors',
      rationale: `Nighttime outdoor PM2.5 stays near ${overnight.pm25} µg/m³. ${
        effectiveHepa
          ? 'Run the bedroom HEPA purifier on quiet sleep mode with doors shut to lower overnight exposure.'
          : 'Keep bedroom exterior windows shut, seal large under-door gaps with a rolled towel, and wet-mop dust before bed.'
      }`,
    },
  ];

  return specs.map(toTimeBlock).sort((a, b) => a.hourStart - b.hourStart);
}

function buildVentilationWindow(ctx: PlanContext): FamilyRoutinePlan['ventilationWindow'] {
  const { bestWin } = ctx;
  const recommended = isVentilationRecommended(ctx);
  const openMinutes = bestWin.meanPm25 <= 25 ? 45 : 20;
  return {
    recommended,
    windowLabel: `${hh(bestWin.startHour)} – ${hh(bestWin.endHour)}`,
    durationMinutes: recommended ? openMinutes : 0,
    instruction: recommended
      ? `Open opposite windows for ${openMinutes} minutes around ${hh(bestWin.startHour)} (${bestWin.meanPm25} µg/m³), then close up.`
      : `Outdoor PM2.5 remains elevated even at the cleanest hour (${bestWin.meanPm25} µg/m³ = ${whoPm25Multiple(bestWin.meanPm25)}× WHO guideline). Keep street-facing windows shut today.`,
  };
}

function buildSummaryNarrative(ctx: PlanContext, memberDirectives: MemberSpecificDirective[]): string {
  const { city, bestWin, isLowBudget, budget, maskMeta, constraints } = ctx;
  const avgReduction =
    memberDirectives.length > 0
      ? Math.round(memberDirectives.reduce((s, d) => s + d.estimatedReductionPct, 0) / memberDirectives.length)
      : 0;
  const strategy = isLowBudget
    ? `a ${maskMeta.label} during travel within a ₹${budget}/month budget`
    : `${constraints.commuteMode === 'metro-rail' ? 'enclosed metro travel' : 'filtered transit'} + indoor HEPA`;
  return `Today's PM2.5 in ${city.name} is ${city.pm25} µg/m³ (${whoPm25Multiple(city.pm25)}× the WHO 24-hour guideline). Shifting outdoor activity to ${hh(bestWin.startHour)}–${hh(bestWin.endHour)} (${bestWin.meanPm25} µg/m³) and using ${strategy} lowers estimated daily inhaled PM2.5 by ~${avgReduction}% across ${memberDirectives.map((d) => d.label).join(', ')}.`;
}

function createPlanContext(city: CityPollutionSnapshot, input: RoutinePlannerInput): PlanContext {
  const { constraints } = input;
  const budget: BudgetBand = constraints.monthlyBudgetInr ?? (constraints.hasHepaPurifier ? '15000' : '500');
  const isLowBudget = budget === '0' || budget === '500';
  return {
    city,
    constraints,
    members: input.members.length > 0 ? Array.from(new Set(input.members)) : DEFAULT_MEMBERS,
    bestWin: findSafestDaylightWindow(city.hourly),
    worstWin: findPeakHazardWindow(city.hourly),
    budget,
    isLowBudget,
    effectiveHepa: constraints.hasHepaPurifier && !isLowBudget,
    runHour: constraints.morningRunHour ?? 7,
    commuteHour: constraints.commuteHour ?? 9,
    childrenCount: constraints.childrenCount ?? 1,
    // Runtime guard: persisted/legacy payloads may carry an unknown mask id.
    maskMeta: MASK_EFFICIENCY[constraints.availableMask] ?? MASK_EFFICIENCY['kn95-kf94'],
  };
}

export function buildDeterministicFamilyRoutinePlan(
  city: CityPollutionSnapshot,
  input: RoutinePlannerInput
): FamilyRoutinePlan {
  const ctx = createPlanContext(city, input);
  const { bestWin, worstWin } = ctx;
  const memberDirectives = ctx.members.map((role) => buildMemberDirective(role, ctx));
  const band = getAqiBand(city.aqi);

  return {
    cityId: city.id,
    cityName: city.name,
    country: city.country,
    generatedAt: new Date().toISOString(),
    modelEngine: 'hawaiq-deterministic-planner',
    currentAqi: city.aqi,
    currentPm25: city.pm25,
    currentPm10: city.pm10,
    whoMultiple: whoPm25Multiple(city.pm25),
    safestDaylightWindow: {
      startLabel: hh(bestWin.startHour),
      endLabel: hh(bestWin.endHour),
      meanAqi: bestWin.meanAqi,
      meanPm25: bestWin.meanPm25,
      boundaryLayerMeters: bestWin.boundaryLayerMeters,
    },
    peakHazardWindow: {
      startLabel: hh(worstWin.startHour),
      endLabel: hh(worstWin.endHour),
      peakAqi: worstWin.peakAqi,
      peakPm25: worstWin.peakPm25,
    },
    ventilationWindow: buildVentilationWindow(ctx),
    summaryHeadline: `${city.name} (${band.label}, AQI ${city.aqi}): Target ${hh(bestWin.startHour)}–${hh(bestWin.endHour)} & Avoid ${hh(worstWin.startHour)} Peak`,
    summaryNarrative: buildSummaryNarrative(ctx, memberDirectives),
    scheduleBlocks: buildScheduleBlocks(ctx),
    memberDirectives,
    groundingCitations: [
      `${city.source.label} (${city.name}: AQI ${city.aqi}, PM2.5 ${city.pm25} µg/m³, PM10 ${city.pm10} µg/m³).`,
      `WHO 2021 Global Air Quality Guidelines (24-h PM2.5: 15 µg/m³; PM10: 45 µg/m³).`,
      `US EPA Exposure Factors Handbook Ch. 6 inhalation rates.`,
    ],
  };
}

interface GeminiPlanSummary {
  summaryHeadline: string;
  summaryNarrative: string;
}

/**
 * Validate Gemini's structured summary. Rejects anything that is not the exact
 * shape, has a trivial headline, or fails to quote the live PM2.5 reading.
 */
export function parseGeminiPlanSummary(raw: unknown, groundingPm25: number): GeminiPlanSummary | null {
  if (!isRecord(raw)) return null;
  const { summaryHeadline, summaryNarrative } = raw;
  if (typeof summaryHeadline !== 'string' || typeof summaryNarrative !== 'string') return null;
  if (summaryHeadline.trim().length <= 8) return null;
  if (!summaryNarrative.includes(String(groundingPm25))) return null;
  return { summaryHeadline: summaryHeadline.trim(), summaryNarrative: summaryNarrative.trim() };
}

function buildPlannerPrompt(
  city: CityPollutionSnapshot,
  basePlan: FamilyRoutinePlan,
  input: RoutinePlannerInput
): string {
  const clean = basePlan.safestDaylightWindow;
  const peak = basePlan.peakHazardWindow;
  return `You are HawaIQ, a calm, practical air-quality planning assistant.
Write a clear, natural 2-sentence daily summary for a household in ${city.name}, ${city.country}.
STRICT GROUNDING RULES:
- Use ONLY these exact figures: Current AQI = ${city.aqi}, Current PM2.5 = ${city.pm25} µg/m³, Current PM10 = ${city.pm10} µg/m³, Cleanest window = ${clean.startLabel}-${clean.endLabel} (AQI ${clean.meanAqi}, PM2.5 ${clean.meanPm25} µg/m³), Peak hour = ${peak.startLabel}-${peak.endLabel} (PM2.5 ${peak.peakPm25} µg/m³).
- Budget tier: ₹${input.constraints.monthlyBudgetInr ?? '15000'}/month.
- Never invent AQI numbers, medical advice, or ungrounded percentages. Avoid marketing buzzwords.
Return JSON: { "summaryHeadline": string, "summaryNarrative": string }`;
}

export async function generateGroundedFamilyRoutinePlan(
  city: CityPollutionSnapshot,
  input: RoutinePlannerInput,
  options: { allowNetwork?: boolean } = {}
): Promise<FamilyRoutinePlan> {
  const basePlan = buildDeterministicFamilyRoutinePlan(city, input);
  const outcome = await callGroundedGeminiJson(
    {
      userPrompt: buildPlannerPrompt(city, basePlan, input),
      timeoutMs: 5500,
      temperature: 0.1,
      allowNetwork: options.allowNetwork,
    },
    (raw) => parseGeminiPlanSummary(raw, city.pm25)
  );

  if (!outcome.ok) return basePlan;
  return {
    ...basePlan,
    modelEngine: 'gemini-vertex-grounded',
    summaryHeadline: outcome.data.summaryHeadline,
    summaryNarrative: outcome.data.summaryNarrative,
  };
}
