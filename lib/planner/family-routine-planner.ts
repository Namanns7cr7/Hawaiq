/**
 * HawaIQ Daily Routine Planner Engine
 *
 * Builds personalized, chronologically sorted daily schedules grounded in:
 *  - The selected city's 24-hour PM2.5, PM10, NO2, O3, and boundary-layer forecast
 *  - Household profiles (Young Child, School-Age Child, Adult, Older Adult, Sensitive Airways, Pregnant Adult)
 *  - Practical constraints: school run, commute timing, exercise hour, and monthly budget (₹0 to ₹15,000+)
 */

import { getAqiBand, whoPm25Multiple } from '@/lib/aqi/epa';
import type { CityPollutionSnapshot, HourlyAqiPoint } from '@/lib/aqi/types';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  calculateExposureDigitalTwin,
  type CommuteModeId,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';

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

function findBestDaylightWindow(hourly: HourlyAqiPoint[]): {
  startHour: number;
  endHour: number;
  meanAqi: number;
  meanPm25: number;
  boundaryLayerMeters: number;
} {
  let bestStart = 14;
  let bestScore = Infinity;
  for (let h = 6; h <= 17; h++) {
    const p1 = hourly[h];
    const p2 = hourly[h + 1];
    if (!p1 || !p2) continue;
    const meanPm25 = (p1.pm25 + p2.pm25) / 2;
    if (meanPm25 < bestScore) {
      bestScore = meanPm25;
      bestStart = h;
    }
  }
  const a = hourly[bestStart] ?? hourly[14];
  const b = hourly[bestStart + 1] ?? a;
  return {
    startHour: bestStart,
    endHour: bestStart + 2,
    meanAqi: Math.round((a.aqi + b.aqi) / 2),
    meanPm25: Number(((a.pm25 + b.pm25) / 2).toFixed(1)),
    boundaryLayerMeters: Math.round((a.boundaryLayerMeters + b.boundaryLayerMeters) / 2),
  };
}

function findPeakHazardWindow(hourly: HourlyAqiPoint[]): {
  startHour: number;
  endHour: number;
  peakAqi: number;
  peakPm25: number;
} {
  let worstHour = 8;
  let maxPm25 = -1;
  for (const pt of hourly) {
    if (pt.pm25 > maxPm25) {
      maxPm25 = pt.pm25;
      worstHour = pt.hour;
    }
  }
  const pt = hourly[worstHour] ?? hourly[8];
  return {
    startHour: worstHour,
    endHour: (worstHour + 2) % 24,
    peakAqi: pt.aqi,
    peakPm25: pt.pm25,
  };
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

export function buildDeterministicFamilyRoutinePlan(
  city: CityPollutionSnapshot,
  input: RoutinePlannerInput
): FamilyRoutinePlan {
  const members: FamilyMemberRole[] =
    input.members.length > 0 ? Array.from(new Set(input.members)) : ['adult', 'child'];
  const bestWin = findBestDaylightWindow(city.hourly);
  const worstWin = findPeakHazardWindow(city.hourly);
  const hasVulnerable = members.some((m) =>
    ['toddler', 'child', 'senior', 'asthmatic', 'pregnant'].includes(m)
  );
  const budget = input.constraints.monthlyBudgetInr ?? (input.constraints.hasHepaPurifier ? '15000' : '500');
  const isLowBudget = budget === '0' || budget === '500';
  const effectiveHepa = input.constraints.hasHepaPurifier && !isLowBudget;
  const runHour = input.constraints.morningRunHour ?? 7;
  const commuteHour = input.constraints.commuteHour ?? 9;
  const childrenCount = input.constraints.childrenCount ?? 1;

  const maskMeta = MASK_EFFICIENCY[input.constraints.availableMask] ?? MASK_EFFICIENCY['kn95-kf94'];

  const memberDirectives: MemberSpecificDirective[] = members.map((role) => {
    const meta = FAMILY_PROFILES[role];
    const displayLabel =
      role === 'child' && childrenCount > 1 ? `${meta.label}ren (×${childrenCount})` : meta.label;
    const isHighSensitivity = ['toddler', 'asthmatic', 'pregnant', 'senior'].includes(role);

    const recommendedMask =
      bestWin.meanAqi <= 50
        ? 'No mask needed in clean hours'
        : role === 'toddler'
          ? 'Keep indoors away from busy roads'
          : isLowBudget && budget === '0'
            ? 'Time trips to lower-PM2.5 hours; avoid roadside queues'
            : budget === '500'
              ? 'Reusable KN95/N95 mask (~₹150–₹300) for outdoor commute'
              : maskMeta.label;

    const maxOutdoorMins =
      bestWin.meanAqi <= 50
        ? 120
        : bestWin.meanAqi <= 100
          ? isHighSensitivity
            ? 45
            : 90
          : bestWin.meanAqi <= 150
            ? isHighSensitivity
              ? 20
              : 45
            : isHighSensitivity
              ? 0
              : 20;

    const exHours = Math.max(1, Math.round(input.constraints.outdoorExerciseMinutes / 60));
    const twin = calculateExposureDigitalTwin(city, {
      profile: role,
      baseline: {
        outdoorExerciseHour: runHour,
        outdoorExerciseDurationHours: exHours,
        exerciseMode: 'outdoor',
        commuteHoursPerDay: input.constraints.officeCommute || input.constraints.schoolRun ? 2 : 1,
        commuteMode: 'transit-open',
        commuteMask: 'none',
        homeVentilation: 'home-open-windows',
        homeHepaActive: false,
      },
      intervention: {
        outdoorExerciseHour: bestWin.startHour,
        outdoorExerciseDurationHours: maxOutdoorMins === 0 ? 0 : exHours,
        exerciseMode: maxOutdoorMins === 0 || city.aqi > 150 ? 'indoor' : 'outdoor',
        commuteHoursPerDay: input.constraints.officeCommute || input.constraints.schoolRun ? 2 : 1,
        commuteMode: input.constraints.commuteMode,
        commuteMask: role === 'toddler' ? 'none' : input.constraints.availableMask,
        homeVentilation: 'home-closed-windows',
        homeHepaActive: effectiveHepa,
      },
    });

    let keyDirective = '';
    if (role === 'toddler') {
      keyDirective =
        bestWin.meanAqi > 100
          ? `Keep playtime indoors with windows facing traffic closed${effectiveHepa ? ' and room purifier running' : ''}. Skip early morning walks when PM2.5 is ${city.hourly[runHour]?.pm25 ?? city.pm25} µg/m³.`
          : `Take short stroller walks between ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 when PM2.5 dips to ${bestWin.meanPm25} µg/m³.`;
    } else if (role === 'child') {
      keyDirective = input.constraints.schoolRun
        ? `For the morning school run (forecast ${city.hourly[8]?.pm25 ?? city.pm25} µg/m³), use enclosed transit or a snug ${maskMeta.label}. Shift outdoor sports to indoor gyms when AQI exceeds 150, or to ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00.`
        : `Schedule outdoor play near ${String(bestWin.startHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³, AQI ${bestWin.meanAqi}) when air mixing is highest.`;
    } else if (role === 'senior') {
      keyDirective = `Skip early dawn walks (surface air inversion holds PM2.5 near ${city.hourly[6]?.pm25 ?? city.pm25} µg/m³). Choose the ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 solar mixing trough (${bestWin.meanPm25} µg/m³) or gentle indoor stretching.`;
    } else if (role === 'asthmatic') {
      keyDirective = `Keep your prescribed reliever inhaler handy and avoid unfiltered traffic plumes (${worstWin.peakPm25} µg/m³ peak). Stay indoors with sealed window gaps during peak evening hours.`;
    } else if (role === 'pregnant') {
      keyDirective = `Higher resting breathing volume raises particulate uptake; use ${input.constraints.commuteMode === 'transit-ac' || input.constraints.commuteMode === 'metro-rail' ? 'enclosed transit' : maskMeta.label} during travel and rest in a closed, clean room during evening smog.`;
    } else {
      const budgetNote =
        budget === '500'
          ? `On a ₹500/month budget, swap the ${String(runHour).padStart(2, '0')}:00 outdoor run for indoor cardio when AQI is severe, wear a ₹150–₹300 N95/KN95 for your ${String(commuteHour).padStart(2, '0')}:00 commute, and seal bedroom window gaps with cloth/tape.`
          : budget === '0'
            ? `Without spending money: move your ${String(runHour).padStart(2, '0')}:00 run indoors or to ${String(bestWin.startHour).padStart(2, '0')}:00, close street windows during peak hours, and damp-mop instead of dry sweeping.`
            : `Move your ${String(runHour).padStart(2, '0')}:00 outdoor workout indoors or to ${String(bestWin.startHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³), and use ${maskMeta.label} during the ${String(commuteHour).padStart(2, '0')}:00 commute.`;
      keyDirective = budgetNote;
    }

    return {
      role,
      label: displayLabel,
      ageRange: meta.ageRange,
      maxRecommendedOutdoorMinutes: maxOutdoorMins,
      recommendedMask,
      bestOutdoorWindow:
        maxOutdoorMins > 0
          ? `${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00`
          : 'Indoors Recommended Today',
      estimatedBaselineDoseUg: twin.baselineTotalPm25Ug,
      estimatedPlannedDoseUg: twin.interventionTotalPm25Ug,
      estimatedReductionPct: twin.reductionPct,
      keyDirective,
    };
  });

  // Build chronological timeline blocks (never out-of-order)
  const rawBlocks: RoutineTimeBlock[] = [];

  // 1. Dawn Inversion Shield (06:00 - 08:00)
  const b1 = sliceMean(city.hourly, 6, 8);
  const b1Band = getAqiBand(b1.aqi);
  rawBlocks.push({
    id: 'dawn-inversion',
    timeWindow: '06:00 – 08:00',
    hourStart: 6,
    hourEnd: 8,
    title: hasVulnerable
      ? 'Early Morning Air Trap (Keep Seniors & Kids Indoors)'
      : 'Early Morning Routine (Move 7 AM Run Indoors)',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b1.aqi,
    forecastPm25: b1.pm25,
    forecastBandLabel: b1Band.shortLabel,
    forecastBandColor: b1Band.color,
    locationAction: 'Indoors · Windows Closed',
    maskRecommendation: 'Indoors (no mask needed)',
    rationale: `Cool morning air keeps pollution near ground level (${b1.pm25} µg/m³, AQI ${b1.aqi}). Keep windows shut${effectiveHepa ? ' and run indoor HEPA filtration' : ' and do warm-up exercises indoors'}.`,
  });

  // 2. Morning Commute (08:00 - 10:00)
  const b2 = sliceMean(city.hourly, 8, 10);
  const b2Band = getAqiBand(b2.aqi);
  const commuteMembers = members.filter((m) => m !== 'toddler');
  const activeCommuteMembers = commuteMembers.length > 0 ? commuteMembers : members;
  rawBlocks.push({
    id: 'morning-commute',
    timeWindow: '08:00 – 10:00',
    hourStart: 8,
    hourEnd: 10,
    title:
      input.constraints.schoolRun && members.includes('child')
        ? 'Protected School Run & Morning Commute'
        : `Morning Commute (${String(commuteHour).padStart(2, '0')}:00 Travel)`,
    targetMembers: activeCommuteMembers,
    targetMemberLabels: activeCommuteMembers.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b2.aqi,
    forecastPm25: b2.pm25,
    forecastBandLabel: b2Band.shortLabel,
    forecastBandColor: b2Band.color,
    locationAction: 'Protected Commute',
    maskRecommendation: b2.aqi > 80 ? maskMeta.label : 'Optional in light traffic',
    rationale: `Traffic coincides with PM2.5 around ${b2.pm25} µg/m³ (AQI ${b2.aqi}). ${
      input.constraints.commuteMode === 'metro-rail'
        ? 'Enclosed metro cars reduce roadside exhaust inhalation compared with open streets.'
        : input.constraints.commuteMode === 'transit-ac'
          ? 'Keep car AC on recirculate so outside exhaust is not pulled into the cabin.'
          : `Wear a snug ${maskMeta.label} on open buses, bikes, or walks to cut inhaled particulates.`
    }`,
  });

  // 3. Cleanest Daylight Window (dynamically ordered and named)
  const bBestBand = getAqiBand(bestWin.meanAqi);
  const ventRecommended =
    bestWin.meanPm25 <= 45 ||
    (input.constraints.naturalVentilationPreferred && bestWin.meanPm25 <= 75);
  rawBlocks.push({
    id: 'cleanest-window',
    timeWindow: `${String(bestWin.startHour).padStart(2, '0')}:00 – ${String(bestWin.endHour).padStart(2, '0')}:00`,
    hourStart: bestWin.startHour,
    hourEnd: bestWin.endHour,
    title: cleanWindowLabelForHour(bestWin.startHour),
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: bestWin.meanAqi,
    forecastPm25: bestWin.meanPm25,
    forecastBandLabel: bBestBand.shortLabel,
    forecastBandColor: bBestBand.color,
    locationAction: ventRecommended ? 'Brief Ventilation Window' : 'Cleanest Daylight Window',
    maskRecommendation:
      bestWin.meanAqi > 110 ? maskMeta.label : 'Light outdoor activity OK away from traffic',
    rationale: `Today's lowest forecast PM2.5 window is ${bestWin.meanPm25} µg/m³ (AQI ${bestWin.meanAqi}, mixing height ~${bestWin.boundaryLayerMeters}m). Best slot for short essential errands or brief walks.`,
  });

  // 4. Midday Indoor Block (11:30 - 15:00)
  const b3 = sliceMean(city.hourly, 12, 15);
  const b3Band = getAqiBand(b3.aqi);
  rawBlocks.push({
    id: 'midday-indoor',
    timeWindow: '12:00 – 15:00',
    hourStart: 12,
    hourEnd: 15,
    title: 'Midday Indoor Focus & Kitchen Ventilation',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b3.aqi,
    forecastPm25: b3.pm25,
    forecastBandLabel: b3Band.shortLabel,
    forecastBandColor: b3Band.color,
    locationAction: 'Indoors · Windows Closed',
    maskRecommendation: 'Indoors',
    rationale: `Ambient PM2.5 averages ${b3.pm25} µg/m³. Use kitchen exhaust fans or cover pans while cooking so indoor smoke does not build up.`,
  });

  // 5. Evening Cooling & Commute (18:00 - 21:00)
  const b5 = sliceMean(city.hourly, 18, 21);
  const b5Band = getAqiBand(b5.aqi);
  rawBlocks.push({
    id: 'evening-seal',
    timeWindow: '18:00 – 21:00',
    hourStart: 18,
    hourEnd: 21,
    title: 'Evening Smog Buildup — Close Windows Before Sunset',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b5.aqi,
    forecastPm25: b5.pm25,
    forecastBandLabel: b5Band.shortLabel,
    forecastBandColor: b5Band.color,
    locationAction: 'Protected Commute',
    maskRecommendation: b5.aqi > 85 ? maskMeta.label : 'Standard evening precautions',
    rationale: `As temperatures drop after sunset, evening traffic emissions accumulate toward ${b5.pm25} µg/m³ (AQI ${b5.aqi}). Close street-facing windows before 17:45.`,
  });

  // 6. Overnight Sleep Sanctuary (21:00 - 06:00)
  const b6 = sliceMean(city.hourly, 21, 24);
  const b6Band = getAqiBand(b6.aqi);
  rawBlocks.push({
    id: 'overnight-sanctuary',
    timeWindow: '21:00 – 06:00',
    hourStart: 21,
    hourEnd: 24,
    title: 'Overnight Recovery (8 Hours Clean Sleep Air)',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b6.aqi,
    forecastPm25: b6.pm25,
    forecastBandLabel: b6Band.shortLabel,
    forecastBandColor: b6Band.color,
    locationAction: 'Indoors · Windows Closed',
    maskRecommendation: 'Sleep Indoors',
    rationale: `Nighttime outdoor PM2.5 stays near ${b6.pm25} µg/m³. ${
      effectiveHepa
        ? 'Run the bedroom HEPA purifier on quiet sleep mode with doors shut to lower overnight exposure.'
        : 'Keep bedroom exterior windows shut, seal large under-door gaps with a rolled towel, and wet-mop dust before bed.'
    }`,
  });

  const scheduleBlocks = rawBlocks.sort((a, b) => a.hourStart - b.hourStart);

  const avgReduction =
    memberDirectives.length > 0
      ? Math.round(
          memberDirectives.reduce((s, d) => s + d.estimatedReductionPct, 0) / memberDirectives.length
        )
      : 0;

  const band = getAqiBand(city.aqi);
  const whoMult = whoPm25Multiple(city.pm25);

  return {
    cityId: city.id,
    cityName: city.name,
    country: city.country,
    generatedAt: new Date().toISOString(),
    modelEngine: 'hawaiq-deterministic-planner',
    currentAqi: city.aqi,
    currentPm25: city.pm25,
    currentPm10: city.pm10,
    whoMultiple: whoMult,
    safestDaylightWindow: {
      startLabel: `${String(bestWin.startHour).padStart(2, '0')}:00`,
      endLabel: `${String(bestWin.endHour).padStart(2, '0')}:00`,
      meanAqi: bestWin.meanAqi,
      meanPm25: bestWin.meanPm25,
      boundaryLayerMeters: bestWin.boundaryLayerMeters,
    },
    peakHazardWindow: {
      startLabel: `${String(worstWin.startHour).padStart(2, '0')}:00`,
      endLabel: `${String(worstWin.endHour).padStart(2, '0')}:00`,
      peakAqi: worstWin.peakAqi,
      peakPm25: worstWin.peakPm25,
    },
    ventilationWindow: {
      recommended: ventRecommended,
      windowLabel: `${String(bestWin.startHour).padStart(2, '0')}:00 – ${String(bestWin.endHour).padStart(2, '0')}:00`,
      durationMinutes: bestWin.meanPm25 <= 25 ? 45 : ventRecommended ? 20 : 0,
      instruction: ventRecommended
        ? `Open opposite windows for ${bestWin.meanPm25 <= 25 ? 45 : 20} minutes around ${String(bestWin.startHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³), then close up.`
        : `Outdoor PM2.5 remains elevated even at the cleanest hour (${bestWin.meanPm25} µg/m³ = ${whoPm25Multiple(bestWin.meanPm25)}× WHO guideline). Keep street-facing windows shut today.`,
    },
    summaryHeadline: `${city.name} (${band.label}, AQI ${city.aqi}): Target ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 & Avoid ${String(worstWin.startHour).padStart(2, '0')}:00 Peak`,
    summaryNarrative: `Today's PM2.5 in ${city.name} is ${city.pm25} µg/m³ (${whoMult}× the WHO 24-hour guideline). Shifting outdoor activity to ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³) and using ${
      isLowBudget
        ? `a ${maskMeta.label} during travel within a ₹${budget}/month budget`
        : `${input.constraints.commuteMode === 'metro-rail' ? 'enclosed metro travel' : 'filtered transit'} + indoor HEPA`
    } lowers estimated daily inhaled PM2.5 by ~${avgReduction}% across ${memberDirectives.map((d) => d.label).join(', ')}.`,
    scheduleBlocks,
    memberDirectives,
    groundingCitations: [
      `${city.source.label} (${city.name}: AQI ${city.aqi}, PM2.5 ${city.pm25} µg/m³, PM10 ${city.pm10} µg/m³).`,
      `WHO 2021 Global Air Quality Guidelines (24-h PM2.5: 15 µg/m³; PM10: 45 µg/m³).`,
      `US EPA Exposure Factors Handbook Ch. 6 inhalation rates.`,
    ],
  };
}

export async function generateGroundedFamilyRoutinePlan(
  city: CityPollutionSnapshot,
  input: RoutinePlannerInput
): Promise<FamilyRoutinePlan> {
  const basePlan = buildDeterministicFamilyRoutinePlan(city, input);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const projectId = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'us-central1';

  if (!apiKey && !projectId) {
    return basePlan;
  }

  try {
    const model = process.env.VERTEX_AI_MODEL?.trim() || 'gemini-2.0-flash';
    let endpoint: string | null = null;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (apiKey) {
      endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    } else if (projectId) {
      const metaCtrl = new AbortController();
      const metaTimer = setTimeout(() => metaCtrl.abort(), 1500);
      try {
        const tokenRes = await fetch(
          'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
          { headers: { 'Metadata-Flavor': 'Google' }, signal: metaCtrl.signal }
        );
        if (tokenRes.ok) {
          const tokenData = await tokenRes.json();
          if (typeof tokenData?.access_token === 'string' && tokenData.access_token) {
            headers.Authorization = `Bearer ${tokenData.access_token}`;
            endpoint = `https://${encodeURIComponent(location)}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
          }
        }
      } finally {
        clearTimeout(metaTimer);
      }
    }

    if (!endpoint) return basePlan;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    const prompt = `You are HawaIQ, a calm, practical air-quality planning assistant.
Write a clear, natural 2-sentence daily summary for a household in ${city.name}, ${city.country}.
STRICT GROUNDING RULES:
- Use ONLY these exact figures: Current AQI = ${city.aqi}, Current PM2.5 = ${city.pm25} µg/m³, Current PM10 = ${city.pm10} µg/m³, Cleanest window = ${basePlan.safestDaylightWindow.startLabel}-${basePlan.safestDaylightWindow.endLabel} (AQI ${basePlan.safestDaylightWindow.meanAqi}, PM2.5 ${basePlan.safestDaylightWindow.meanPm25} µg/m³), Peak hour = ${basePlan.peakHazardWindow.startLabel}-${basePlan.peakHazardWindow.endLabel} (PM2.5 ${basePlan.peakHazardWindow.peakPm25} µg/m³).
- Budget tier: ₹${input.constraints.monthlyBudgetInr ?? '15000'}/month.
- Never invent AQI numbers, medical advice, or ungrounded percentages. Avoid marketing buzzwords.
Return JSON: { "summaryHeadline": string, "summaryNarrative": string }`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
      if (!res.ok) return basePlan;

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return basePlan;
      const parsed = JSON.parse(text);
      if (
        typeof parsed.summaryHeadline === 'string' &&
        typeof parsed.summaryNarrative === 'string' &&
        parsed.summaryNarrative.includes(String(city.pm25))
      ) {
        return {
          ...basePlan,
          modelEngine: 'gemini-vertex-grounded',
          summaryHeadline: parsed.summaryHeadline,
          summaryNarrative: parsed.summaryNarrative,
        };
      }
      return basePlan;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return basePlan;
  }
}
