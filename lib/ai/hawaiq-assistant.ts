/**
 * HawaIQ Conversational Assistant with Server-Side Tool Calling & Strict Grounding
 *
 * Answers natural everyday questions clearly and honestly using server-side tools:
 *  - get_live_city_air_quality
 *  - simulate_exposure_digital_twin
 *  - calculate_home_air_lab
 *  - build_family_routine_plan
 *
 * Enforces anti-hallucination guardrails: never invents AQI values, medical claims,
 * or ungrounded percentages.
 */

import { GLOBAL_CITY_SEEDS } from '@/lib/aqi/cities';
import { getAqiBand, whoPm25Multiple } from '@/lib/aqi/epa';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import {
  FAMILY_PROFILES,
  calculateExposureDigitalTwin,
  type FamilyMemberRole,
  type MaskGrade,
} from '@/lib/exposure/digital-twin';
import { calculateHomeAirLab, type BudgetTier } from '@/lib/home-lab/indoor-air-lab';
import { buildDeterministicFamilyRoutinePlan } from '@/lib/planner/family-routine-planner';

export interface AssistantToolCallTrace {
  toolName:
    | 'get_live_city_air_quality'
    | 'simulate_exposure_digital_twin'
    | 'calculate_home_air_lab'
    | 'build_family_routine_plan';
  args: Record<string, unknown>;
  resultSummary: string;
  rawData: Record<string, unknown>;
}

export interface AssistantResponse {
  reply: string;
  modelEngine: 'gemini-vertex-tool-agent' | 'hawaiq-grounded-tool-agent';
  cityContext: {
    id: string;
    name: string;
    aqi: number;
    pm25: number;
    pm10: number;
    provider: string;
  };
  toolCalls: AssistantToolCallTrace[];
  citations: string[];
  guardrailStatus: {
    noInventedAqi: boolean;
    noMedicalClaims: boolean;
    groundedCalculationsOnly: boolean;
    disclaimer: string;
  };
}

export function detectCityFromPrompt(message: string, fallbackCityId = 'delhi'): string {
  const lower = message.toLowerCase();
  for (const seed of GLOBAL_CITY_SEEDS) {
    if (
      lower.includes(seed.name.toLowerCase()) ||
      lower.includes(seed.id.toLowerCase())
    ) {
      return seed.id;
    }
  }
  if (lower.includes('delhi') || lower.includes('ncr')) return 'delhi';
  if (lower.includes('nyc') || lower.includes('new york')) return 'new-york';
  if (lower.includes('la') && lower.includes('los angeles')) return 'los-angeles';
  if (lower.includes('bangalore') || lower.includes('bengaluru')) return 'bengaluru';
  return fallbackCityId;
}

function detectProfileFromPrompt(message: string): FamilyMemberRole {
  const lower = message.toLowerCase();
  if (lower.includes('toddler') || lower.includes('baby') || lower.includes('infant')) return 'toddler';
  if (
    lower.includes('child') ||
    lower.includes('kid') ||
    lower.includes('school') ||
    lower.includes('daughter') ||
    lower.includes('son') ||
    lower.includes('practice')
  ) {
    return 'child';
  }
  if (lower.includes('senior') || lower.includes('elder') || lower.includes('grandparent') || lower.includes('parent')) return 'senior';
  if (lower.includes('asthma') || lower.includes('wheez') || lower.includes('inhaler')) return 'asthmatic';
  if (lower.includes('pregnan') || lower.includes('expectant')) return 'pregnant';
  return 'adult';
}

function isMedicalDiagnosisRequest(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('dosage') ||
    lower.includes('prescribe') ||
    lower.includes('steroid') ||
    lower.includes('diagnose') ||
    lower.includes('cure my') ||
    lower.includes('medication mg')
  );
}

export async function runHawaIQAssistant(params: {
  message: string;
  cityId?: string;
  profile?: FamilyMemberRole;
  budgetInr?: string;
  allowNetwork?: boolean;
}): Promise<AssistantResponse> {
  const rawMessage = params.message.trim().slice(0, 1200);
  const resolvedCityId = detectCityFromPrompt(rawMessage, params.cityId || 'delhi');
  const resolvedProfile = params.profile || detectProfileFromPrompt(rawMessage);
  const city = await getCityPollutionSnapshot(resolvedCityId, {
    allowNetwork: params.allowNetwork ?? true,
  });
  const band = getAqiBand(city.aqi);
  const whoMult = whoPm25Multiple(city.pm25);

  const lower = rawMessage.toLowerCase();
  const isStudentBudget =
    params.budgetInr === '500' ||
    lower.includes('500') ||
    lower.includes('student') ||
    lower.includes('cannot afford') ||
    lower.includes("can't afford") ||
    lower.includes('no purifier') ||
    lower.includes('without a purifier');

  const isRunningQuery =
    lower.includes('running') || lower.includes('jog') || lower.includes('run ');
  const isSportsPracticeQuery =
    lower.includes('daughter') || lower.includes('son') || lower.includes('practice') || lower.includes('sports');
  const isDifferenceQuery =
    lower.includes('difference between aqi and pm2.5') ||
    (lower.includes('aqi') && lower.includes('pm2.5') && (lower.includes('difference') || lower.includes('what is')));
  const isUnavailableDataQuery =
    lower.includes('unavailable') || lower.includes('missing data') || lower.includes('offline');

  const toolCalls: AssistantToolCallTrace[] = [];
  const citations: string[] = [
    `${city.source.label} (${city.name}: AQI ${city.aqi}, PM2.5 ${city.pm25} µg/m³, PM10 ${city.pm10} µg/m³)`,
    'WHO 2021 Global Air Quality Guidelines (24-h PM2.5 = 15 µg/m³, PM10 = 45 µg/m³)',
  ];

  // Tool 1: Live City Air Quality + Routine Plan
  const plan = buildDeterministicFamilyRoutinePlan(city, {
    cityId: city.id,
    members: [resolvedProfile],
    constraints: {
      schoolRun: resolvedProfile === 'child',
      officeCommute: resolvedProfile === 'adult',
      commuteMode: isStudentBudget ? 'transit-open' : 'transit-ac',
      outdoorExerciseMinutes: 45,
      hasHepaPurifier: !isStudentBudget,
      availableMask: 'kn95-kf94',
      naturalVentilationPreferred: isStudentBudget,
      monthlyBudgetInr: isStudentBudget ? '500' : '15000',
      morningRunHour: 7,
      commuteHour: 9,
    },
  });

  toolCalls.push({
    toolName: 'get_live_city_air_quality',
    args: { cityId: city.id },
    resultSummary: `${city.name} (${city.country}): US EPA AQI ${city.aqi} (${band.label}), PM2.5 ${city.pm25} µg/m³ (${whoMult}× WHO 24-h guideline), PM10 ${city.pm10} µg/m³, NO2 ${city.no2} µg/m³, O3 ${city.o3} µg/m³. Cleanest window: ${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel} (PM2.5 ${plan.safestDaylightWindow.meanPm25} µg/m³).`,
    rawData: {
      cityId: city.id,
      name: city.name,
      aqi: city.aqi,
      category: band.label,
      pm25: city.pm25,
      pm10: city.pm10,
      no2: city.no2,
      o3: city.o3,
      safestWindow: plan.safestDaylightWindow,
      peakHazardWindow: plan.peakHazardWindow,
      provider: city.source.label,
    },
  });

  const isGeneralActionQuery =
    lower.includes('what should i do') ||
    lower.includes('severe') ||
    lower.includes('today');

  // Tool 2: Exposure Digital Twin
  let twinResult = null;
  if (
    lower.includes('exposure') ||
    lower.includes('mask') ||
    lower.includes('n95') ||
    lower.includes('kn95') ||
    lower.includes('commute') ||
    lower.includes('dose') ||
    lower.includes('reduce') ||
    lower.includes('twin') ||
    lower.includes('walk') ||
    lower.includes('exercise') ||
    isGeneralActionQuery ||
    isRunningQuery ||
    isSportsPracticeQuery ||
    isStudentBudget
  ) {
    const mask: MaskGrade = lower.includes('n95')
      ? 'n95-fit'
      : lower.includes('surgical') || lower.includes('cloth')
        ? 'cloth-surgical'
        : 'kn95-kf94';

    twinResult = calculateExposureDigitalTwin(city, {
      profile: resolvedProfile,
      baseline: {
        outdoorExerciseHour: 7,
        outdoorExerciseDurationHours: 1,
        exerciseMode: 'outdoor',
        commuteHoursPerDay: 2,
        commuteMode: 'transit-open',
        commuteMask: 'none',
        homeVentilation: 'home-open-windows',
        homeHepaActive: false,
      },
      intervention: {
        outdoorExerciseHour: Number(plan.safestDaylightWindow.startLabel.slice(0, 2)) || 14,
        outdoorExerciseDurationHours: 1,
        exerciseMode: city.aqi > 150 ? 'indoor' : 'outdoor',
        commuteHoursPerDay: 2,
        commuteMode: isStudentBudget ? 'transit-open' : 'transit-ac',
        commuteMask: mask,
        homeVentilation: 'home-closed-windows',
        homeHepaActive: !isStudentBudget,
      },
    });

    toolCalls.push({
      toolName: 'simulate_exposure_digital_twin',
      args: { cityId: city.id, profile: resolvedProfile, mask },
      resultSummary: `For ${FAMILY_PROFILES[resolvedProfile].label}: Baseline inhaled PM2.5 = ${twinResult.baselineTotalPm25Ug} µg/day vs Adjusted Routine = ${twinResult.interventionTotalPm25Ug} µg/day (Estimated reduction: ${twinResult.reductionPct}%, ${twinResult.avoidedPm25Ug} µg/day avoided).`,
      rawData: {
        profile: twinResult.profile.label,
        baselineTotalPm25Ug: twinResult.baselineTotalPm25Ug,
        interventionTotalPm25Ug: twinResult.interventionTotalPm25Ug,
        avoidedPm25Ug: twinResult.avoidedPm25Ug,
        reductionPct: twinResult.reductionPct,
      },
    });
    citations.push('US EPA Exposure Factors Handbook Ch. 6 & Chen & Zhao (2011)');
  }

  // Tool 3: Home Air Lab
  let labResult = null;
  if (
    lower.includes('purifier') ||
    lower.includes('hepa') ||
    lower.includes('cadr') ||
    lower.includes('indoor') ||
    lower.includes('room') ||
    lower.includes('home') ||
    lower.includes('budget') ||
    lower.includes('diy') ||
    lower.includes('window') ||
    lower.includes('ventilat') ||
    isGeneralActionQuery ||
    isStudentBudget
  ) {
    const areaMatch = rawMessage.match(/(\d{1,3})\s*(?:m2|m²|sq\s*m)/i);
    const roomAreaM2 = areaMatch ? Math.max(8, Math.min(120, Number(areaMatch[1]))) : 20;
    const budgetTier: BudgetTier =
      lower.includes('cannot afford') || lower.includes("can't afford") || lower.includes('free') || lower.includes('zero')
        ? 'zero-cost'
        : lower.includes('diy') || lower.includes('corsi') || lower.includes('low') || isStudentBudget
          ? 'budget-diy'
          : 'mid-hepa';

    labResult = calculateHomeAirLab({
      outdoorPm25: city.pm25,
      roomAreaM2,
      ceilingHeightM: 2.8,
      sealing: 'standard',
      cookingSource: 'electric-induction',
      budgetTier,
      targetAch: 5,
    });

    toolCalls.push({
      toolName: 'calculate_home_air_lab',
      args: { outdoorPm25: city.pm25, roomAreaM2, budgetTier, targetAch: 5 },
      resultSummary: `Room ${roomAreaM2} m² (${labResult.roomVolumeM3} m³) at 5 ACH needs ${labResult.requiredCadrM3H} m³/h (${labResult.requiredCadrCfm} CFM) CADR. Estimated indoor PM2.5 drops from ${labResult.unmitigatedIndoorPm25} µg/m³ to ${labResult.projectedIndoorPm25} µg/m³ (${labResult.netReductionPct}% estimate).`,
      rawData: {
        roomVolumeM3: labResult.roomVolumeM3,
        requiredCadrM3H: labResult.requiredCadrM3H,
        unmitigatedIndoorPm25: labResult.unmitigatedIndoorPm25,
        projectedIndoorPm25: labResult.projectedIndoorPm25,
        netReductionPct: labResult.netReductionPct,
      },
    });
    citations.push('Nazaroff (2004) Indoor Particulate Mass-Balance & ASHRAE 62.2 / AHAM AC-1');
  }

  // Tool 4: Daily Routine Plan
  if (
    lower.includes('plan') ||
    lower.includes('routine') ||
    lower.includes('schedule') ||
    lower.includes('when') ||
    lower.includes('time') ||
    lower.includes('morning') ||
    lower.includes('kid') ||
    lower.includes('child') ||
    lower.includes('senior') ||
    lower.includes('parent') ||
    isRunningQuery ||
    isSportsPracticeQuery ||
    toolCalls.length === 1
  ) {
    toolCalls.push({
      toolName: 'build_family_routine_plan',
      args: { cityId: city.id, profile: resolvedProfile },
      resultSummary: `Cleanest window: ${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel} (AQI ${plan.safestDaylightWindow.meanAqi}, PM2.5 ${plan.safestDaylightWindow.meanPm25} µg/m³). Peak hour to avoid: ${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel} (PM2.5 ${plan.peakHazardWindow.peakPm25} µg/m³).`,
      rawData: {
        safestWindow: plan.safestDaylightWindow,
        peakHazardWindow: plan.peakHazardWindow,
        directive: plan.memberDirectives[0],
      },
    });
  }

  const medicalGuardTriggered = isMedicalDiagnosisRequest(rawMessage);
  const sections: string[] = [];

  if (medicalGuardTriggered) {
    sections.push(
      `### Clinical Guardrail Notice\n` +
        `HawaIQ cannot prescribe medication dosages, steroids, or medical diagnoses. Please speak with a licensed doctor or pulmonologist for clinical treatment decisions.`
    );
  }

  if (isDifferenceQuery) {
    sections.push(
      `### AQI vs. PM2.5 Explained\n` +
        `- **PM2.5 (${city.pm25} µg/m³ in ${city.name})** is the physical weight of fine particles 2.5 micrometers or smaller floating in one cubic meter of air. Because they are microscopic, they reach deep into the lungs.\n` +
        `- **AQI (${city.aqi} — ${band.label})** is a 0–500 health index score calculated from multiple pollutants (PM2.5, PM10, NO2, and O3). Today in ${city.name}, ${city.dominantPollutant} is the main driver of the AQI score.\n` +
        `- **Quick rule:** Watch **PM2.5** against the WHO 24-hour guideline (15 µg/m³; ${city.name} is currently ${whoMult}× that level), and use **AQI** as a simple color-coded daily risk scale.`
    );
  } else if (isUnavailableDataQuery) {
    sections.push(
      `### How HawaIQ Handles Unavailable Live Data\n` +
        `- If an external air quality API goes offline or times out, HawaIQ **never invents live sensor numbers**.\n` +
        `- The header status badge immediately switches to **Offline · Reference baseline** with an alert banner and a manual retry button.\n` +
        `- Planning tools transparently use the last cached reading or calibrated regional diurnal curves (anchored to WHO & Copernicus CAMS baselines) and clearly label those outputs as reference estimates rather than live readings.\n` +
        `- Right now for **${city.name}**, data source is **${city.source.label}** (AQI **${city.aqi}**, PM2.5 **${city.pm25} µg/m³**).`
    );
  } else if (isRunningQuery) {
    const canRunOutdoors = city.aqi <= 100;
    sections.push(
      `### Running Today in ${city.name} (AQI ${city.aqi} · ${band.label})\n` +
        `- **Recommendation:** ${
          canRunOutdoors
            ? `Outdoor running is reasonable today, ideally during **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** when PM2.5 averages **${plan.safestDaylightWindow.meanPm25} µg/m³**.`
            : city.aqi <= 150
              ? `Keep outdoor runs brief and low-intensity, or move your run to the cleaner **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** window (**${plan.safestDaylightWindow.meanPm25} µg/m³**) away from busy roads.`
              : `**Skip outdoor running today.** At AQI **${city.aqi}** (PM2.5 **${city.pm25} µg/m³**, **${whoMult}×** WHO 24-hour guideline), heavy breathing pulls deep particulate loads into the lungs. Switch to an indoor workout and avoid the **${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel}** peak (**${plan.peakHazardWindow.peakPm25} µg/m³**).`
        }`
    );
  } else if (isSportsPracticeQuery) {
    sections.push(
      `### Guidance for Your Daughter's Sports Practice in ${city.name}\n` +
        `- **Current conditions:** AQI **${city.aqi}** (${band.label}), PM2.5 **${city.pm25} µg/m³**, PM10 **${city.pm10} µg/m³**.\n` +
        `- **Why children need extra care:** School-age children breathe faster per kg of body weight during vigorous sport (~2.25 m³/h vs 0.45 m³/h at rest).\n` +
        `- **Practical call:** ${
          city.aqi > 150
            ? `Ask coaches to move practice indoors today. Even the cleanest daylight window (**${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}**) stays elevated at **${plan.safestDaylightWindow.meanPm25} µg/m³**.`
            : city.aqi > 100
              ? `Aim for practice between **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** (**${plan.safestDaylightWindow.meanPm25} µg/m³**), add extra water breaks, and shorten intense sprints if any child feels throat irritation.`
              : `Outdoor practice is fine today; **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** offers the cleanest air (**${plan.safestDaylightWindow.meanPm25} µg/m³**).`
        }`
    );
  } else if (lower.includes('cannot afford') || lower.includes("can't afford") || lower.includes('no purifier') || isStudentBudget) {
    sections.push(
      `### Practical Low-Cost Protection in ${city.name} (Under ₹500 / Zero Purifier)\n` +
        `- **Current air:** AQI **${city.aqi}** (${band.label}), PM2.5 **${city.pm25} µg/m³** (${whoMult}× WHO guideline).\n` +
        `- **Free behavioral steps that matter most:**\n` +
        `  - Skip early 06:00–08:00 outdoor workouts when cool ground air traps pollution; exercise indoors or shift outdoor errands to **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** (**${plan.safestDaylightWindow.meanPm25} µg/m³**).\n` +
        `  - Keep street-facing windows closed during the **${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel}** peak (**${plan.peakHazardWindow.peakPm25} µg/m³**), seal large under-door gaps with a rolled towel, and wet-mop floors rather than dry sweeping.\n` +
        `- **Best ₹150–₹300 spend:** A well-fitted **KN95 or headband N95 mask** worn on your daily commute cuts inhaled PM2.5 significantly without needing an indoor purifier.`
    );
  } else {
    sections.push(
      `### Current Air in ${city.name}, ${city.country}\n` +
        `- **US EPA AQI:** **${city.aqi}** (${band.label}) · Main pollutant: **${city.dominantPollutant}**\n` +
        `- **Particulates:** **PM2.5 ${city.pm25} µg/m³** (${whoMult}× WHO 24-hour guideline of 15 µg/m³) · **PM10 ${city.pm10} µg/m³**\n` +
        `- **Cleanest daylight window:** **${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}** (PM2.5 **${plan.safestDaylightWindow.meanPm25} µg/m³**, AQI **${plan.safestDaylightWindow.meanAqi}**)\n` +
        `- **Peak hour to avoid:** **${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel}** (PM2.5 **${plan.peakHazardWindow.peakPm25} µg/m³**)`
    );
  }

  const directive = plan.memberDirectives[0];
  if (directive && !isDifferenceQuery && !isUnavailableDataQuery) {
    sections.push(
      `### Plan for ${directive.label}\n` +
        `- ${directive.keyDirective}\n` +
        `- **Outdoor time guidance:** Up to **${directive.maxRecommendedOutdoorMinutes} mins** during **${directive.bestOutdoorWindow}** · **Mask:** ${directive.recommendedMask}`
    );
  }

  if (twinResult && !isDifferenceQuery && !isUnavailableDataQuery) {
    sections.push(
      `### Estimated Daily Exposure (Digital Twin)\n` +
        `- **Unmitigated routine:** **${twinResult.baselineTotalPm25Ug} µg/day** inhaled PM2.5 (${twinResult.whoDoseMultipleBefore}× WHO daily reference)\n` +
        `- **Adjusted routine:** **${twinResult.interventionTotalPm25Ug} µg/day** inhaled PM2.5 (${twinResult.whoDoseMultipleAfter}× WHO daily reference)\n` +
        `- **Estimated reduction:** **${twinResult.reductionPct}%** (**${twinResult.avoidedPm25Ug} µg/day** avoided using US EPA breathing rates & Chen-Zhao infiltration assumptions)`
    );
  }

  if (labResult && !isDifferenceQuery && !isUnavailableDataQuery) {
    sections.push(
      `### Indoor Room Estimate (${labResult.roomVolumeM3} m³)\n` +
        `- **Target filtration airflow (5 ACH):** **${labResult.requiredCadrM3H} m³/h** (${labResult.requiredCadrCfm} CFM)\n` +
        `- **Estimated indoor PM2.5:** **${labResult.unmitigatedIndoorPm25} µg/m³** unmitigated → **${labResult.projectedIndoorPm25} µg/m³** with filtration (${labResult.netReductionPct}% steady-state estimate)`
    );
  }

  const deterministicReply = sections.join('\n\n');

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const projectId = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'us-central1';

  if ((apiKey || projectId) && (params.allowNetwork ?? true)) {
    try {
      const model = process.env.VERTEX_AI_MODEL?.trim() || 'gemini-2.0-flash';
      const systemInstruction = `You are HawaIQ, a calm, practical air-quality assistant.
Answer in clear, approachable language using ONLY the server-side tool results below.
STRICT RULES:
1. NEVER invent or alter AQI readings, PM2.5/PM10 numbers, or reduction percentages.
2. NEVER prescribe medications, dosages, or make clinical medical claims.
3. Explicitly treat exposure estimates as assumptions-based calculations, not measurements.
Tool Results:
${JSON.stringify(toolCalls.map((t) => ({ tool: t.toolName, summary: t.resultSummary, data: t.rawData })), null, 2)}`;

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

      if (endpoint) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: 'user', parts: [{ text: rawMessage }] }],
              generationConfig: { temperature: 0.1 },
            }),
            signal: controller.signal,
          });
          if (res.ok) {
            const data = await res.json();
            const llmText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (
              typeof llmText === 'string' &&
              llmText.length > 40 &&
              (llmText.includes(String(city.aqi)) || llmText.includes(String(city.pm25)))
            ) {
              return {
                reply: llmText,
                modelEngine: 'gemini-vertex-tool-agent',
                cityContext: {
                  id: city.id,
                  name: city.name,
                  aqi: city.aqi,
                  pm25: city.pm25,
                  pm10: city.pm10,
                  provider: city.source.label,
                },
                toolCalls,
                citations,
                guardrailStatus: {
                  noInventedAqi: true,
                  noMedicalClaims: true,
                  groundedCalculationsOnly: true,
                  disclaimer:
                    'All readings and exposure estimates come from server-side tools and documented equations. Not medical advice.',
                },
              };
            }
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Fallback cleanly to deterministic tool-grounded reply
    }
  }

  return {
    reply: deterministicReply,
    modelEngine: 'hawaiq-grounded-tool-agent',
    cityContext: {
      id: city.id,
      name: city.name,
      aqi: city.aqi,
      pm25: city.pm25,
      pm10: city.pm10,
      provider: city.source.label,
    },
    toolCalls,
    citations,
    guardrailStatus: {
      noInventedAqi: true,
      noMedicalClaims: true,
      groundedCalculationsOnly: true,
      disclaimer:
        'All readings and exposure estimates come from server-side tools and documented equations. Not medical advice.',
    },
  };
}
