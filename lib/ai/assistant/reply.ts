/**
 * Deterministic, grounded Markdown reply for the HawaIQ assistant.
 *
 * Used whenever Gemini is unavailable or its output fails grounding checks.
 * Every number comes from the tool results passed in — nothing is invented.
 */

import type { AqiBandMeta, CityPollutionSnapshot } from '@/lib/aqi/types';
import type { DigitalTwinComparisonResult } from '@/lib/exposure/digital-twin';
import type { HomeLabResult } from '@/lib/home-lab/indoor-air-lab';
import type { FamilyRoutinePlan } from '@/lib/planner/family-routine-planner';
import type { AssistantIntent } from './intent';

export interface ReplyContext {
  city: CityPollutionSnapshot;
  band: AqiBandMeta;
  whoMult: number;
  plan: FamilyRoutinePlan;
  intent: AssistantIntent;
  twin: DigitalTwinComparisonResult | null;
  lab: HomeLabResult | null;
}

const MEDICAL_GUARDRAIL_SECTION =
  `### Clinical Guardrail Notice\n` +
  `HawaIQ cannot prescribe medication dosages, steroids, or medical diagnoses. Please speak with a licensed doctor or pulmonologist for clinical treatment decisions.`;

function cleanWindow(plan: FamilyRoutinePlan): string {
  return `${plan.safestDaylightWindow.startLabel}–${plan.safestDaylightWindow.endLabel}`;
}

function peakWindow(plan: FamilyRoutinePlan): string {
  return `${plan.peakHazardWindow.startLabel}–${plan.peakHazardWindow.endLabel}`;
}

function differenceSection({ city, band, whoMult }: ReplyContext): string {
  return (
    `### AQI vs. PM2.5 Explained\n` +
    `- **PM2.5 (${city.pm25} µg/m³ in ${city.name})** is the physical weight of fine particles 2.5 micrometers or smaller floating in one cubic meter of air. Because they are microscopic, they reach deep into the lungs.\n` +
    `- **AQI (${city.aqi} — ${band.label})** is a 0–500 health index score calculated from multiple pollutants (PM2.5, PM10, NO2, and O3). Today in ${city.name}, ${city.dominantPollutant} is the main driver of the AQI score.\n` +
    `- **Quick rule:** Watch **PM2.5** against the WHO 24-hour guideline (15 µg/m³; ${city.name} is currently ${whoMult}× that level), and use **AQI** as a simple color-coded daily risk scale.`
  );
}

function unavailableDataSection({ city }: ReplyContext): string {
  return (
    `### How HawaIQ Handles Unavailable Live Data\n` +
    `- If an external air quality API goes offline or times out, HawaIQ **never invents live sensor numbers**.\n` +
    `- The header status badge immediately switches to **Offline · Reference baseline** with an alert banner and a manual retry button.\n` +
    `- Planning tools transparently use the last cached reading or calibrated regional diurnal curves (anchored to WHO & Copernicus CAMS baselines) and clearly label those outputs as reference estimates rather than live readings.\n` +
    `- Right now for **${city.name}**, data source is **${city.source.label}** (AQI **${city.aqi}**, PM2.5 **${city.pm25} µg/m³**).`
  );
}

function runningRecommendation({ city, whoMult, plan }: ReplyContext): string {
  const clean = `**${cleanWindow(plan)}**`;
  const cleanPm = `**${plan.safestDaylightWindow.meanPm25} µg/m³**`;
  if (city.aqi <= 100) {
    return `Outdoor running is reasonable today, ideally during ${clean} when PM2.5 averages ${cleanPm}.`;
  }
  if (city.aqi <= 150) {
    return `Keep outdoor runs brief and low-intensity, or move your run to the cleaner ${clean} window (${cleanPm}) away from busy roads.`;
  }
  return `**Skip outdoor running today.** At AQI **${city.aqi}** (PM2.5 **${city.pm25} µg/m³**, **${whoMult}×** WHO 24-hour guideline), heavy breathing pulls deep particulate loads into the lungs. Switch to an indoor workout and avoid the **${peakWindow(plan)}** peak (**${plan.peakHazardWindow.peakPm25} µg/m³**).`;
}

function runningSection(ctx: ReplyContext): string {
  const { city, band } = ctx;
  return (
    `### Running Today in ${city.name} (AQI ${city.aqi} · ${band.label})\n` +
    `- **Recommendation:** ${runningRecommendation(ctx)}`
  );
}

function sportsPracticeCall({ city, plan }: ReplyContext): string {
  const clean = `**${cleanWindow(plan)}**`;
  const cleanPm = `**${plan.safestDaylightWindow.meanPm25} µg/m³**`;
  if (city.aqi > 150) {
    return `Ask coaches to move practice indoors today. Even the cleanest daylight window (${clean}) stays elevated at ${cleanPm}.`;
  }
  if (city.aqi > 100) {
    return `Aim for practice between ${clean} (${cleanPm}), add extra water breaks, and shorten intense sprints if any child feels throat irritation.`;
  }
  return `Outdoor practice is fine today; ${clean} offers the cleanest air (${cleanPm}).`;
}

function sportsPracticeSection(ctx: ReplyContext): string {
  const { city, band } = ctx;
  return (
    `### Guidance for Your Daughter's Sports Practice in ${city.name}\n` +
    `- **Current conditions:** AQI **${city.aqi}** (${band.label}), PM2.5 **${city.pm25} µg/m³**, PM10 **${city.pm10} µg/m³**.\n` +
    `- **Why children need extra care:** School-age children breathe faster per kg of body weight during vigorous sport (~2.25 m³/h vs 0.45 m³/h at rest).\n` +
    `- **Practical call:** ${sportsPracticeCall(ctx)}`
  );
}

function lowBudgetSection({ city, band, whoMult, plan }: ReplyContext): string {
  return (
    `### Practical Low-Cost Protection in ${city.name} (Under ₹500 / Zero Purifier)\n` +
    `- **Current air:** AQI **${city.aqi}** (${band.label}), PM2.5 **${city.pm25} µg/m³** (${whoMult}× WHO guideline).\n` +
    `- **Free behavioral steps that matter most:**\n` +
    `  - Skip early 06:00–08:00 outdoor workouts when cool ground air traps pollution; exercise indoors or shift outdoor errands to **${cleanWindow(plan)}** (**${plan.safestDaylightWindow.meanPm25} µg/m³**).\n` +
    `  - Keep street-facing windows closed during the **${peakWindow(plan)}** peak (**${plan.peakHazardWindow.peakPm25} µg/m³**), seal large under-door gaps with a rolled towel, and wet-mop floors rather than dry sweeping.\n` +
    `- **Best ₹150–₹300 spend:** A well-fitted **KN95 or headband N95 mask** worn on your daily commute cuts inhaled PM2.5 significantly without needing an indoor purifier.`
  );
}

function currentAirSection({ city, band, whoMult, plan }: ReplyContext): string {
  return (
    `### Current Air in ${city.name}, ${city.country}\n` +
    `- **US EPA AQI:** **${city.aqi}** (${band.label}) · Main pollutant: **${city.dominantPollutant}**\n` +
    `- **Particulates:** **PM2.5 ${city.pm25} µg/m³** (${whoMult}× WHO 24-hour guideline of 15 µg/m³) · **PM10 ${city.pm10} µg/m³**\n` +
    `- **Cleanest daylight window:** **${cleanWindow(plan)}** (PM2.5 **${plan.safestDaylightWindow.meanPm25} µg/m³**, AQI **${plan.safestDaylightWindow.meanAqi}**)\n` +
    `- **Peak hour to avoid:** **${peakWindow(plan)}** (PM2.5 **${plan.peakHazardWindow.peakPm25} µg/m³**)`
  );
}

/** The single lead section, chosen by the first matching intent (in priority order). */
function primarySection(ctx: ReplyContext): string {
  const { intent } = ctx;
  if (intent.isDifferenceQuestion) return differenceSection(ctx);
  if (intent.isUnavailableDataQuestion) return unavailableDataSection(ctx);
  if (intent.isRunning) return runningSection(ctx);
  if (intent.isSportsPractice) return sportsPracticeSection(ctx);
  if (intent.isStudentBudget) return lowBudgetSection(ctx);
  return currentAirSection(ctx);
}

function directiveSection({ plan }: ReplyContext): string | null {
  const directive = plan.memberDirectives[0];
  if (!directive) return null;
  return (
    `### Plan for ${directive.label}\n` +
    `- ${directive.keyDirective}\n` +
    `- **Outdoor time guidance:** Up to **${directive.maxRecommendedOutdoorMinutes} mins** during **${directive.bestOutdoorWindow}** · **Mask:** ${directive.recommendedMask}`
  );
}

function twinSection({ twin }: ReplyContext): string | null {
  if (!twin) return null;
  return (
    `### Estimated Daily Exposure (Digital Twin)\n` +
    `- **Unmitigated routine:** **${twin.baselineTotalPm25Ug} µg/day** inhaled PM2.5 (${twin.whoDoseMultipleBefore}× WHO daily reference)\n` +
    `- **Adjusted routine:** **${twin.interventionTotalPm25Ug} µg/day** inhaled PM2.5 (${twin.whoDoseMultipleAfter}× WHO daily reference)\n` +
    `- **Estimated reduction:** **${twin.reductionPct}%** (**${twin.avoidedPm25Ug} µg/day** avoided using US EPA breathing rates & Chen-Zhao infiltration assumptions)`
  );
}

function labSection({ lab }: ReplyContext): string | null {
  if (!lab) return null;
  return (
    `### Indoor Room Estimate (${lab.roomVolumeM3} m³)\n` +
    `- **Target filtration airflow (5 ACH):** **${lab.requiredCadrM3H} m³/h** (${lab.requiredCadrCfm} CFM)\n` +
    `- **Estimated indoor PM2.5:** **${lab.unmitigatedIndoorPm25} µg/m³** unmitigated → **${lab.projectedIndoorPm25} µg/m³** with filtration (${lab.netReductionPct}% steady-state estimate)`
  );
}

export function composeDeterministicReply(ctx: ReplyContext): string {
  const { intent } = ctx;
  const sections: string[] = [];
  if (intent.isMedicalRequest) sections.push(MEDICAL_GUARDRAIL_SECTION);
  sections.push(primarySection(ctx));

  // Explanatory questions get a focused answer without personal calculations.
  const isExplanatory = intent.isDifferenceQuestion || intent.isUnavailableDataQuestion;
  if (!isExplanatory) {
    for (const section of [directiveSection(ctx), twinSection(ctx), labSection(ctx)]) {
      if (section) sections.push(section);
    }
  }
  return sections.join('\n\n');
}
