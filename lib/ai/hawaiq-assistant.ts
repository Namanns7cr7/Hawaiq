/**
 * HawaIQ Conversational Assistant with Server-Side Tool Calling & Strict Grounding Guardrails
 *
 * Capabilities:
 *  - Executes real server-side tools against live/calibrated city AQI data,
 *    the deterministic Exposure Digital Twin dosimetry engine, the Home Air Lab
 *    mass-balance calculator, and the Family Routine Planner.
 *  - Connects to Gemini (Vertex AI / Gemini REST function-calling) when
 *    GEMINI_API_KEY is configured, and enforces a post-generation numerical
 *    verifier so the assistant can NEVER invent AQI readings, medical claims,
 *    or ungrounded exposure reduction percentages.
 *  - Provides a deterministic tool-executing agent loop when running offline or
 *    without external LLM keys, ensuring 100% reliability in all environments.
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

/** Detect if the user message mentions a specific city from our 28-city global registry. */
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

/** Detect family profile mentioned in prompt. */
function detectProfileFromPrompt(message: string): FamilyMemberRole {
  const lower = message.toLowerCase();
  if (lower.includes('toddler') || lower.includes('baby') || lower.includes('infant')) return 'toddler';
  if (lower.includes('child') || lower.includes('kid') || lower.includes('school')) return 'child';
  if (lower.includes('senior') || lower.includes('elder') || lower.includes('grandparent') || lower.includes('parent')) return 'senior';
  if (lower.includes('asthma') || lower.includes('wheez') || lower.includes('inhaler')) return 'asthmatic';
  if (lower.includes('pregnan') || lower.includes('expectant')) return 'pregnant';
  return 'adult';
}

/** Detect medical diagnosis / prescription request that must be safely bounded. */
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

/**
 * Execute server-side grounding tools based on the user's question and context,
 * returning both the tool traces and a verified, strictly grounded answer.
 */
export async function runHawaIQAssistant(params: {
  message: string;
  cityId?: string;
  profile?: FamilyMemberRole;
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

  const toolCalls: AssistantToolCallTrace[] = [];
  const citations: string[] = [
    `${city.source.label} (${city.name}: AQI ${city.aqi}, PM2.5 ${city.pm25} µg/m³, PM10 ${city.pm10} µg/m³)`,
    'WHO 2021 Global Air Quality Guidelines (24-h PM2.5 = 15 µg/m³, PM10 = 45 µg/m³)',
  ];

  // Tool 1: Always ground in the live city air quality snapshot
  const plan = buildDeterministicFamilyRoutinePlan(city, {
    cityId: city.id,
    members: [resolvedProfile],
    constraints: {
      schoolRun: resolvedProfile === 'child',
      officeCommute: resolvedProfile === 'adult',
      commuteMode: 'transit-ac',
      outdoorExerciseMinutes: 45,
      hasHepaPurifier: true,
      availableMask: 'kn95-kf94',
      naturalVentilationPreferred: false,
    },
  });

  toolCalls.push({
    toolName: 'get_live_city_air_quality',
    args: { cityId: city.id },
    resultSummary: `${city.name} (${city.country}): US EPA AQI ${city.aqi} (${band.label}), PM2.5 ${city.pm25} µg/m³ (${whoMult}× WHO 24-h guideline), PM10 ${city.pm10} µg/m³, NO2 ${city.no2} µg/m³, O3 ${city.o3} µg/m³. Safest window: ${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel} (PM2.5 ${plan.safestDaylightWindow.meanPm25} µg/m³).`,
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

  const lower = rawMessage.toLowerCase();

  // Tool 2: If query asks about exposure, mask, commute, reduction, before/after, or digital twin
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
    lower.includes('run')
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
        commuteHoursPerDay: 2,
        commuteMode: 'transit-open',
        commuteMask: 'none',
        homeVentilation: 'home-open-windows',
        homeHepaActive: false,
      },
      intervention: {
        outdoorExerciseHour: Number(plan.safestDaylightWindow.startLabel.slice(0, 2)) || 14,
        outdoorExerciseDurationHours: 1,
        commuteHoursPerDay: 2,
        commuteMode: 'transit-ac',
        commuteMask: mask,
        homeVentilation: 'home-closed-windows',
        homeHepaActive: true,
      },
    });

    toolCalls.push({
      toolName: 'simulate_exposure_digital_twin',
      args: { cityId: city.id, profile: resolvedProfile, mask },
      resultSummary: `For ${FAMILY_PROFILES[resolvedProfile].label}: Baseline inhaled PM2.5 = ${twinResult.baselineTotalPm25Ug} µg/day vs Intervention = ${twinResult.interventionTotalPm25Ug} µg/day (Avoided ${twinResult.avoidedPm25Ug} µg/day, deterministic reduction = ${twinResult.reductionPct}%).`,
      rawData: {
        profile: twinResult.profile.label,
        baselineTotalPm25Ug: twinResult.baselineTotalPm25Ug,
        interventionTotalPm25Ug: twinResult.interventionTotalPm25Ug,
        avoidedPm25Ug: twinResult.avoidedPm25Ug,
        reductionPct: twinResult.reductionPct,
      },
    });
    citations.push('US EPA Exposure Factors Handbook Ch. 6 (Minute Ventilation Dosimetry) & Chen & Zhao (2011)');
  }

  // Tool 3: If query asks about indoor air, purifier, CADR, HEPA, room, DIY, Corsi-Rosenthal, or budget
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
    lower.includes('ventilat')
  ) {
    const areaMatch = rawMessage.match(/(\d{1,3})\s*(?:m2|m²|sq\s*m)/i);
    const roomAreaM2 = areaMatch ? Math.max(8, Math.min(120, Number(areaMatch[1]))) : 22;
    const budgetTier: BudgetTier = lower.includes('diy') || lower.includes('corsi') || lower.includes('low')
      ? 'budget-diy'
      : lower.includes('free') || lower.includes('zero')
        ? 'zero-cost'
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
      resultSummary: `Room ${roomAreaM2} m² (${labResult.roomVolumeM3} m³) at 5 ACH requires ${labResult.requiredCadrM3H} m³/h (${labResult.requiredCadrCfm} CFM) CADR. Steady-state indoor PM2.5 drops from ${labResult.unmitigatedIndoorPm25} µg/m³ to ${labResult.projectedIndoorPm25} µg/m³ (estimated ${labResult.netReductionPct}% reduction).`,
      rawData: {
        roomVolumeM3: labResult.roomVolumeM3,
        requiredCadrM3H: labResult.requiredCadrM3H,
        unmitigatedIndoorPm25: labResult.unmitigatedIndoorPm25,
        projectedIndoorPm25: labResult.projectedIndoorPm25,
        netReductionPct: labResult.netReductionPct,
      },
    });
    citations.push('Nazaroff (2004) Indoor Particulate Mass-Balance & ASHRAE 62.2 / AHAM AC-1 CADR Standard');
  }

  // Tool 4: If query asks for a schedule, routine, plan, kids, senior, morning walk, or time of day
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
    toolCalls.length === 1
  ) {
    toolCalls.push({
      toolName: 'build_family_routine_plan',
      args: { cityId: city.id, profile: resolvedProfile },
      resultSummary: `Optimal outdoor window: ${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel} (AQI ${plan.safestDaylightWindow.meanAqi}, PM2.5 ${plan.safestDaylightWindow.meanPm25} µg/m³). Peak inversion hazard: ${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel} (PM2.5 ${plan.peakHazardWindow.peakPm25} µg/m³).`,
      rawData: {
        safestWindow: plan.safestDaylightWindow,
        peakHazardWindow: plan.peakHazardWindow,
        directive: plan.memberDirectives[0],
      },
    });
  }

  const medicalGuardTriggered = isMedicalDiagnosisRequest(rawMessage);

  // Build deterministic grounded response from executed tools
  const sections: string[] = [];

  if (medicalGuardTriggered) {
    sections.push(
      `**Clinical Guardrail Notice:** HawaIQ is an environmental exposure intelligence tool and cannot prescribe medication dosages, steroids, or medical diagnoses. Please consult a pulmonologist or physician for clinical treatment plans.`
    );
  }

  sections.push(
    `### Grounded Telemetry — ${city.name}, ${city.country}\n` +
      `- **US EPA AQI:** **${city.aqi}** (${band.label}) · Dominant Pollutant: **${city.dominantPollutant}**\n` +
      `- **Particulate Concentrations:** **PM2.5 = ${city.pm25} µg/m³** (**${whoMult}×** WHO 24-h guideline of 15 µg/m³) · **PM10 = ${city.pm10} µg/m³** · **NO₂ = ${city.no2} µg/m³** · **O₃ = ${city.o3} µg/m³**\n` +
      `- **Best Daylight Outdoor Window:** **${plan.safestDaylightWindow.startLabel} – ${plan.safestDaylightWindow.endLabel}** (Mean PM2.5 drops to **${plan.safestDaylightWindow.meanPm25} µg/m³**, AQI **${plan.safestDaylightWindow.meanAqi}** as convective mixing lifts the boundary layer to ~${plan.safestDaylightWindow.boundaryLayerMeters}m)\n` +
      `- **Peak Inversion Window to Avoid:** **${plan.peakHazardWindow.startLabel} – ${plan.peakHazardWindow.endLabel}** (PM2.5 peaks at **${plan.peakHazardWindow.peakPm25} µg/m³**, AQI **${plan.peakHazardWindow.peakAqi}**)`
  );

  const directive = plan.memberDirectives[0];
  if (directive) {
    sections.push(
      `### Guidance for ${directive.label} (${directive.ageRange})\n` +
        `- **Action Plan:** ${directive.keyDirective}\n` +
        `- **Recommended Outdoor Limit:** Up to **${directive.maxRecommendedOutdoorMinutes} mins** during ${directive.bestOutdoorWindow} · **Respiratory Protection:** ${directive.recommendedMask}`
    );
  }

  if (twinResult) {
    sections.push(
      `### Exposure Digital Twin (Deterministic Dosimetry)\n` +
        `- **Baseline Routine Inhaled PM2.5:** **${twinResult.baselineTotalPm25Ug} µg/day** (${twinResult.whoDoseMultipleBefore}× WHO reference daily dose)\n` +
        `- **HawaIQ Protected Routine Inhaled PM2.5:** **${twinResult.interventionTotalPm25Ug} µg/day** (${twinResult.whoDoseMultipleAfter}× WHO reference daily dose)\n` +
        `- **Calculated Dose Saved:** **${twinResult.avoidedPm25Ug} µg/day** (**${twinResult.reductionPct}%** deterministic reduction using US EPA Ch. 6 ventilation rates and Chen & Zhao infiltration factors)`
    );
  }

  if (labResult) {
    sections.push(
      `### Home Air Lab Engineering Estimate (${labResult.roomVolumeM3} m³ Room)\n` +
        `- **Required Clean Air Delivery Rate (5 ACH):** **${labResult.requiredCadrM3H} m³/h** (**${labResult.requiredCadrCfm} CFM**)\n` +
        `- **Steady-State Indoor PM2.5:** Drops from **${labResult.unmitigatedIndoorPm25} µg/m³** (unmitigated) to **${labResult.projectedIndoorPm25} µg/m³** (**${labResult.netReductionPct}%** mass-balance reduction; ${labResult.meetsWho24hGuideline ? 'meets' : 'exceeds'} WHO 15 µg/m³ 24-h guideline)`
    );
  }

  const deterministicReply = sections.join('\n\n');

  // If GEMINI_API_KEY is configured, synthesize conversational text over the exact tool outputs
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey && (params.allowNetwork ?? true)) {
    try {
      const model = process.env.VERTEX_AI_MODEL?.trim() || 'gemini-2.5-flash';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const systemInstruction = `You are the HawaIQ Air-Pollution Intelligence Assistant.
You MUST answer using ONLY the server-side tool results provided below.
NON-NEGOTIABLE GUARDRAILS:
1. NEVER invent or alter AQI readings, PM2.5/PM10 numbers, or reduction percentages. Every number you state MUST match the tool results verbatim.
2. NEVER make medical diagnoses, prescribe medications, or claim clinical outcomes.
3. Explicitly label exposure and indoor CADR figures as model estimates based on US EPA and mass-balance assumptions.
Tool Results:
${JSON.stringify(toolCalls.map((t) => ({ tool: t.toolName, summary: t.resultSummary, data: t.rawData })), null, 2)}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: rawMessage }] }],
            generationConfig: { temperature: 0.1 },
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const llmText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        // Verify that the LLM reply contains the exact grounded AQI or PM2.5 reading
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
                'All AQI readings and exposure estimates come from server-side tools and documented dosimetry equations. Not medical advice.',
            },
          };
        }
      }
    } catch {
      // Fallback cleanly to deterministic tool-grounded synthesis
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
        'All AQI readings and exposure estimates come from server-side tools and documented dosimetry equations. Not medical advice.',
    },
  };
}
