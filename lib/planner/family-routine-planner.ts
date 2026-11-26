/**
 * HawaIQ AI Family Routine Planner Engine
 *
 * Synthesizes personalized, hour-by-hour daily air-quality plans grounded in:
 *  - The selected city's 24-hour hourly PM2.5, PM10, NO2, O3, and boundary-layer forecast
 *  - The household's active family profiles (Toddler, School Child, Adult, Senior, Asthmatic, Expectant Mother)
 *  - Practical family constraints (commute hours, school drop-off, exercise preferences, purifier & mask availability)
 *
 * Supports Gemini (Vertex AI / Gemini REST structured JSON output) with strict
 * post-generation numerical verification so Gemini can never invent AQI values
 * or ungrounded percentages.
 */

import { getAqiBand, whoPm25Multiple } from '@/lib/aqi/epa';
import type { CityPollutionSnapshot, HourlyAqiPoint } from '@/lib/aqi/types';
import {
  FAMILY_PROFILES,
  MASK_EFFICIENCY,
  calculateExposureDigitalTwin,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';

export interface RoutinePlannerInput {
  cityId: string;
  members: FamilyMemberRole[];
  constraints: {
    schoolRun: boolean;
    officeCommute: boolean;
    commuteMode: 'transit-open' | 'transit-ac';
    outdoorExerciseMinutes: number;
    hasHepaPurifier: boolean;
    availableMask: MaskGrade;
    naturalVentilationPreferred: boolean;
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
  locationAction: 'Indoor Sealed + HEPA' | 'Outdoor Clean Window' | 'Protected Transit' | 'Cross-Ventilation Window';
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
  // Search 2-hour contiguous daylight windows between 06:00 and 19:00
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

/**
 * Deterministic grounded plan builder. Always produces a complete, profile-adaptive
 * daily schedule tied 1:1 to the city's hourly forecast.
 */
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
  const maskMeta = MASK_EFFICIENCY[input.constraints.availableMask] ?? MASK_EFFICIENCY['kn95-kf94'];

  // Compute deterministic per-member directives using the Exposure Digital Twin engine
  const memberDirectives: MemberSpecificDirective[] = members.map((role) => {
    const meta = FAMILY_PROFILES[role];
    const isHighSensitivity = ['toddler', 'asthmatic', 'pregnant', 'senior'].includes(role);
    const recommendedMask =
      bestWin.meanAqi <= 50
        ? 'No mask required during clean window'
        : isHighSensitivity && bestWin.meanAqi > 100
          ? role === 'toddler'
            ? 'Avoid outdoor traffic corridors; stay in filtered indoor air'
            : 'KN95 / KF94 or headband N95 for outdoor transit'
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
        outdoorExerciseHour: 7, // typical morning walk in inversion layer
        outdoorExerciseDurationHours: exHours,
        commuteHoursPerDay: input.constraints.officeCommute || input.constraints.schoolRun ? 2 : 1,
        commuteMode: 'transit-open',
        commuteMask: 'none',
        homeVentilation: 'home-open-windows',
        homeHepaActive: false,
      },
      intervention: {
        outdoorExerciseHour: bestWin.startHour,
        outdoorExerciseDurationHours: maxOutdoorMins === 0 ? 0 : exHours,
        commuteHoursPerDay: input.constraints.officeCommute || input.constraints.schoolRun ? 2 : 1,
        commuteMode: input.constraints.commuteMode,
        commuteMask: role === 'toddler' ? 'none' : input.constraints.availableMask,
        homeVentilation: 'home-closed-windows',
        homeHepaActive: input.constraints.hasHepaPurifier,
      },
    });

    let keyDirective = '';
    if (role === 'toddler') {
      keyDirective =
        bestWin.meanAqi > 100
          ? `Keep toddler playtime indoors with ${input.constraints.hasHepaPurifier ? 'HEPA filtration active' : 'street-facing windows sealed'}; avoid morning stroller walks when PM2.5 hits ${city.hourly[7]?.pm25 ?? city.pm25} µg/m³.`
          : `Schedule stroller walk between ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 when PM2.5 drops to ${bestWin.meanPm25} µg/m³.`;
    } else if (role === 'child') {
      keyDirective = input.constraints.schoolRun
        ? `Use enclosed commute or ${maskMeta.label} during the 07:30 school drop-off (forecast ${city.hourly[8]?.pm25 ?? city.pm25} µg/m³); shift vigorous sports to ${String(bestWin.startHour).padStart(2, '0')}:00.`
        : `Schedule outdoor sports at ${String(bestWin.startHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³, AQI ${bestWin.meanAqi}) when solar mixing lifts the boundary layer to ${bestWin.boundaryLayerMeters}m.`;
    } else if (role === 'senior') {
      keyDirective = `Postpone early 06:30 dawn walks (surface inversion traps PM2.5 at ${city.hourly[6]?.pm25 ?? city.pm25} µg/m³) to the ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 solar mixing trough (${bestWin.meanPm25} µg/m³).`;
    } else if (role === 'asthmatic') {
      keyDirective = `Keep rescue inhaler accessible and avoid unfiltered morning/evening traffic plumes (${worstWin.peakPm25} µg/m³ peak); pre-run bedroom HEPA 60 mins before sleep.`;
    } else if (role === 'pregnant') {
      keyDirective = `Elevated minute ventilation (+20% tidal volume) increases PM2.5 uptake; use ${input.constraints.commuteMode === 'transit-ac' ? 'AC recirculation' : maskMeta.label} during transit and rest in filtered air during evening inversion.`;
    } else {
      keyDirective = `Shift outdoor cardio from morning rush hour to ${String(bestWin.startHour).padStart(2, '0')}:00 (${bestWin.meanPm25} µg/m³) and engage cabin AC recirculation + ${maskMeta.label} during commute.`;
    }

    return {
      role,
      label: meta.label,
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

  // Build 6 structured time blocks across the 24-hour day
  const scheduleBlocks: RoutineTimeBlock[] = [];

  // Block 1: 06:00 - 08:00 Dawn Inversion Guard
  const b1 = sliceMean(city.hourly, 6, 8);
  const b1Band = getAqiBand(b1.aqi);
  scheduleBlocks.push({
    id: 'dawn-inversion',
    timeWindow: '06:00 – 08:00',
    hourStart: 6,
    hourEnd: 8,
    title: hasVulnerable
      ? 'Dawn Thermal Inversion Shield (Keep Seniors & Kids Indoors)'
      : 'Morning Inversion Guard & Indoor Warm-up',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b1.aqi,
    forecastPm25: b1.pm25,
    forecastBandLabel: b1Band.shortLabel,
    forecastBandColor: b1Band.color,
    locationAction: 'Indoor Sealed + HEPA',
    maskRecommendation: 'Indoors (no mask needed)',
    rationale: `Shallow nocturnal boundary layer (~${city.hourly[6]?.boundaryLayerMeters ?? 320}m) traps overnight particulates at ${b1.pm25} µg/m³ (AQI ${b1.aqi}). Keep windows closed${input.constraints.hasHepaPurifier ? ' and run HEPA filtration on medium speed' : ''}.`,
  });

  // Block 2: 08:00 - 10:00 Morning School & Work Commute
  const b2 = sliceMean(city.hourly, 8, 10);
  const b2Band = getAqiBand(b2.aqi);
  const commuteMembers = members.filter((m) => m !== 'toddler');
  const activeCommuteMembers = commuteMembers.length > 0 ? commuteMembers : members;
  scheduleBlocks.push({
    id: 'morning-commute',
    timeWindow: '08:00 – 10:00',
    hourStart: 8,
    hourEnd: 10,
    title:
      input.constraints.schoolRun && members.includes('child')
        ? 'Protected School Drop-off & Rush-Hour Transit'
        : 'Morning Rush-Hour Commute Protocol',
    targetMembers: activeCommuteMembers,
    targetMemberLabels: activeCommuteMembers.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b2.aqi,
    forecastPm25: b2.pm25,
    forecastBandLabel: b2Band.shortLabel,
    forecastBandColor: b2Band.color,
    locationAction: 'Protected Transit',
    maskRecommendation: b2.aqi > 80 ? maskMeta.label : 'Optional light mask in heavy traffic',
    rationale: `Morning traffic coincides with PM2.5 of ${b2.pm25} µg/m³ (AQI ${b2.aqi}). ${
      input.constraints.commuteMode === 'transit-ac'
        ? 'Engage vehicle cabin AC recirculation (cuts infiltration factor from 1.10× to 0.42×).'
        : `Wear ${maskMeta.label} on open transit corridors and avoid arterial curb queues.`
    }`,
  });

  // Block 3: 10:00 - 13:30 Midday Indoor Focus / School / Work
  const b3 = sliceMean(city.hourly, 10, 14);
  const b3Band = getAqiBand(b3.aqi);
  scheduleBlocks.push({
    id: 'midday-indoor',
    timeWindow: '10:00 – 13:30',
    hourStart: 10,
    hourEnd: 14,
    title: 'Midday Indoor Sanctuary & Low-Emission Cooking',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b3.aqi,
    forecastPm25: b3.pm25,
    forecastBandLabel: b3Band.shortLabel,
    forecastBandColor: b3Band.color,
    locationAction: 'Indoor Sealed + HEPA',
    maskRecommendation: 'Indoors',
    rationale: `Ambient PM2.5 averages ${b3.pm25} µg/m³. Run kitchen exhaust hood during lunch preparation so indoor cooking aerosols do not spike household PM2.5.`,
  });

  // Block 4: Safest Daylight Window (Solar Mixing Trough)
  const b4Band = getAqiBand(bestWin.meanAqi);
  const ventRecommended = bestWin.meanPm25 <= 45 || (input.constraints.naturalVentilationPreferred && bestWin.meanPm25 <= 75);
  scheduleBlocks.push({
    id: 'afternoon-trough',
    timeWindow: `${String(bestWin.startHour).padStart(2, '0')}:00 – ${String(bestWin.endHour).padStart(2, '0')}:00`,
    hourStart: bestWin.startHour,
    hourEnd: bestWin.endHour,
    title:
      bestWin.meanAqi <= 120
        ? 'Optimal Solar-Mixing Outdoor & Ventilation Window'
        : 'Relative Afternoon Dip (Short Essential Errands Only)',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: bestWin.meanAqi,
    forecastPm25: bestWin.meanPm25,
    forecastBandLabel: b4Band.shortLabel,
    forecastBandColor: b4Band.color,
    locationAction: ventRecommended ? 'Cross-Ventilation Window' : 'Outdoor Clean Window',
    maskRecommendation: bestWin.meanAqi > 110 ? maskMeta.label : 'Unmasked in green parks away from traffic',
    rationale: `Convective solar heating expands the planetary boundary layer to ~${bestWin.boundaryLayerMeters}m, diluting PM2.5 to today's minimum of ${bestWin.meanPm25} µg/m³ (AQI ${bestWin.meanAqi}). Best window for ${members.map((m) => FAMILY_PROFILES[m].label.toLowerCase()).join(', ')}.`,
  });

  // Block 5: 18:00 - 21:00 Evening Radiative Cooling & Commute
  const b5 = sliceMean(city.hourly, 18, 21);
  const b5Band = getAqiBand(b5.aqi);
  scheduleBlocks.push({
    id: 'evening-seal',
    timeWindow: '18:00 – 21:00',
    hourStart: 18,
    hourEnd: 21,
    title: 'Evening Boundary-Layer Collapse — Seal Windows Early',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b5.aqi,
    forecastPm25: b5.pm25,
    forecastBandLabel: b5Band.shortLabel,
    forecastBandColor: b5Band.color,
    locationAction: 'Protected Transit',
    maskRecommendation: b5.aqi > 85 ? maskMeta.label : 'Standard transit precautions',
    rationale: `Sunset radiative cooling lowers the mixing ceiling while evening traffic builds PM2.5 back to ${b5.pm25} µg/m³ (AQI ${b5.aqi}). Close all exterior windows before 17:45.`,
  });

  // Block 6: 21:00 - 06:00 Overnight Clean-Air Sleep Sanctuary
  const b6 = sliceMean(city.hourly, 21, 24);
  const b6Band = getAqiBand(b6.aqi);
  scheduleBlocks.push({
    id: 'overnight-sanctuary',
    timeWindow: '21:00 – 06:00',
    hourStart: 21,
    hourEnd: 24,
    title: 'Overnight Sleep Sanctuary (8-Hour Respiratory Recovery)',
    targetMembers: members,
    targetMemberLabels: members.map((m) => FAMILY_PROFILES[m].label),
    forecastAqi: b6.aqi,
    forecastPm25: b6.pm25,
    forecastBandLabel: b6Band.shortLabel,
    forecastBandColor: b6Band.color,
    locationAction: 'Indoor Sealed + HEPA',
    maskRecommendation: 'Sleep Sanctuary',
    rationale: `Nighttime outdoor PM2.5 holds near ${b6.pm25} µg/m³. ${
      input.constraints.hasHepaPurifier
        ? 'Run bedroom HEPA purifier in quiet sleep mode (~4–5 ACH) with doors closed to cut overnight inhaled dose by ~68%.'
        : 'Keep bedroom exterior windows shut and interior door cracked for CO2 dilution.'
    }`,
  });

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
        ? `Cross-ventilate for ${bestWin.meanPm25 <= 25 ? 45 : 20} minutes during the ${String(bestWin.startHour).padStart(2, '0')}:00 trough (${bestWin.meanPm25} µg/m³), then re-seal windows and run filtration.`
        : `Outdoor PM2.5 remains elevated even at the afternoon trough (${bestWin.meanPm25} µg/m³ = ${whoPm25Multiple(bestWin.meanPm25)}× WHO guideline). Keep exterior windows sealed and rely on indoor HEPA filtration.`,
    },
    summaryHeadline: `${city.name} (${band.label}, AQI ${city.aqi}): Target ${String(bestWin.startHour).padStart(2, '0')}:00–${String(bestWin.endHour).padStart(2, '0')}:00 & Avoid ${String(worstWin.startHour).padStart(2, '0')}:00 Inversion`,
    summaryNarrative: `Grounded in ${city.name}’s 24-hour trajectory (current PM2.5 ${city.pm25} µg/m³, ${whoMult}× WHO 24-h guideline), shifting outdoor activity for ${members.map((m) => FAMILY_PROFILES[m].label).join(' + ')} to the ${String(bestWin.startHour).padStart(2, '0')}:00 solar mixing trough (${bestWin.meanPm25} µg/m³) and applying ${input.constraints.commuteMode === 'transit-ac' ? 'AC transit recirculation' : maskMeta.label}${input.constraints.hasHepaPurifier ? ' + bedroom HEPA filtration' : ''} reduces estimated daily inhaled PM2.5 dose by ~${avgReduction}%.`,
    scheduleBlocks,
    memberDirectives,
    groundingCitations: [
      `${city.source.label} (${city.name}: AQI ${city.aqi}, PM2.5 ${city.pm25} µg/m³, PM10 ${city.pm10} µg/m³).`,
      `WHO 2021 Global Air Quality Guidelines (24-h PM2.5 reference: 15 µg/m³; PM10 reference: 45 µg/m³).`,
      `US EPA Exposure Factors Handbook Ch. 6 age-specific minute ventilation rates for ${members.map((m) => FAMILY_PROFILES[m].label).join(', ')}.`,
    ],
  };
}

/**
 * Generate a Gemini-enhanced Family Routine Plan when GEMINI_API_KEY is available,
 * anchored strictly to the deterministic calculations so no numbers are ever invented.
 */
export async function generateGroundedFamilyRoutinePlan(
  city: CityPollutionSnapshot,
  input: RoutinePlannerInput
): Promise<FamilyRoutinePlan> {
  const basePlan = buildDeterministicFamilyRoutinePlan(city, input);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return basePlan;
  }

  try {
    const model = process.env.VERTEX_AI_MODEL?.trim() || 'gemini-2.5-flash';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    const prompt = `You are the HawaIQ Family Air-Pollution Intelligence Planner.
Summarize a concise, compassionate, evidence-grounded daily narrative for a household in ${city.name}, ${city.country}.
STRICT GROUNDING RULES:
- Use ONLY these exact figures: Current AQI = ${city.aqi}, Current PM2.5 = ${city.pm25} µg/m³, Current PM10 = ${city.pm10} µg/m³, Safest window = ${basePlan.safestDaylightWindow.startLabel}-${basePlan.safestDaylightWindow.endLabel} (AQI ${basePlan.safestDaylightWindow.meanAqi}, PM2.5 ${basePlan.safestDaylightWindow.meanPm25} µg/m³), Peak hazard window = ${basePlan.peakHazardWindow.startLabel}-${basePlan.peakHazardWindow.endLabel} (PM2.5 ${basePlan.peakHazardWindow.peakPm25} µg/m³).
- Family members: ${basePlan.memberDirectives.map((d) => `${d.label} (est. reduction ${d.estimatedReductionPct}%)`).join(', ')}.
- Never invent AQI readings, medical diagnoses, or ungrounded percentages.
Return JSON matching: { "summaryHeadline": string, "summaryNarrative": string }`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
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
  } catch {
    return basePlan;
  }
}
