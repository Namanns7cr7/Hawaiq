/**
 * Client-side validation of HawaIQ API response bodies.
 *
 * Browser code must not trust `res.json()`: a proxy error page, a partial
 * deploy, or a schema drift would otherwise surface as `undefined` crashes in
 * React. These guards check the fields the UI actually renders.
 * Type-only imports keep server modules (Gemini, env) out of the client bundle.
 */

import type { AssistantResponse } from '@/lib/ai/hawaiq-assistant';
import type { FamilyRoutinePlan } from '@/lib/planner/family-routine-planner';
import { isFiniteNumber, isRecord } from './guards';

const ASSISTANT_ENGINES = new Set(['gemini-vertex-tool-agent', 'hawaiq-grounded-tool-agent']);

function isToolCallTrace(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.toolName === 'string' &&
    typeof value.resultSummary === 'string' &&
    isRecord(value.args) &&
    isRecord(value.rawData)
  );
}

function isCityContext(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.provider === 'string' &&
    [value.aqi, value.pm25, value.pm10].every(isFiniteNumber)
  );
}

function isGuardrailStatus(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.noInventedAqi === 'boolean' &&
    typeof value.noMedicalClaims === 'boolean' &&
    typeof value.groundedCalculationsOnly === 'boolean' &&
    typeof value.disclaimer === 'string'
  );
}

export function isAssistantResponse(data: unknown): data is AssistantResponse {
  if (!isRecord(data)) return false;
  const { reply, modelEngine, toolCalls, citations } = data;
  return (
    typeof reply === 'string' &&
    reply.length > 0 &&
    typeof modelEngine === 'string' &&
    ASSISTANT_ENGINES.has(modelEngine) &&
    isCityContext(data.cityContext) &&
    Array.isArray(toolCalls) &&
    toolCalls.every(isToolCallTrace) &&
    Array.isArray(citations) &&
    citations.every((c) => typeof c === 'string') &&
    isGuardrailStatus(data.guardrailStatus)
  );
}

export function parseAssistantResponse(data: unknown): AssistantResponse | null {
  return isAssistantResponse(data) ? data : null;
}

function isWindow(value: unknown, numericKeys: readonly string[]): boolean {
  return (
    isRecord(value) &&
    typeof value.startLabel === 'string' &&
    typeof value.endLabel === 'string' &&
    numericKeys.every((k) => isFiniteNumber(value[k]))
  );
}

function isFamilyRoutinePlan(plan: unknown): plan is FamilyRoutinePlan {
  if (!isRecord(plan)) return false;
  return (
    typeof plan.cityId === 'string' &&
    typeof plan.summaryHeadline === 'string' &&
    typeof plan.summaryNarrative === 'string' &&
    isFiniteNumber(plan.currentAqi) &&
    isWindow(plan.safestDaylightWindow, ['meanAqi', 'meanPm25']) &&
    isWindow(plan.peakHazardWindow, ['peakAqi', 'peakPm25']) &&
    isRecord(plan.ventilationWindow) &&
    Array.isArray(plan.scheduleBlocks) &&
    plan.scheduleBlocks.every((b) => isRecord(b) && typeof b.id === 'string' && isFiniteNumber(b.hourStart)) &&
    Array.isArray(plan.memberDirectives) &&
    plan.memberDirectives.every((d) => isRecord(d) && typeof d.role === 'string' && typeof d.label === 'string')
  );
}

/** Extract and validate `plan` from a `/api/planner` body. */
export function parsePlannerResponse(data: unknown): FamilyRoutinePlan | null {
  if (!isRecord(data)) return null;
  return isFamilyRoutinePlan(data.plan) ? data.plan : null;
}
