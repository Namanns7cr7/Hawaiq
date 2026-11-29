/**
 * Centralized Server-Side Gemini & Vertex AI Client.
 *
 * Unifies:
 *  - Google Generative Language API (`GEMINI_API_KEY`)
 *  - Google Cloud Run Vertex AI Metadata Server ADC (`GOOGLE_CLOUD_PROJECT`)
 *  - Bounded request timeouts & zero uncontrolled retries
 *  - Prompt-injection delimiter isolation (`<user_query>`)
 *  - Strict grounding/schema validation before returning model output
 */

import { getGeminiConfig } from '@/lib/config/env';
import { sanitizeUserPrompt } from '@/lib/security/rate-limit';
import { isNonEmptyString, isRecord } from '@/lib/validation/guards';

export type GeminiFailureReason = 'unconfigured' | 'network' | 'timeout' | 'http' | 'invalid-output';

export type GeminiCallOutcome<T> =
  | { ok: true; data: T; model: string }
  | { ok: false; reason: GeminiFailureReason; status?: number };

const INVALID_OUTPUT = { ok: false, reason: 'invalid-output' } as const satisfies GeminiCallOutcome<never>;

export interface GeminiRequestBase {
  systemInstruction?: string;
  userPrompt: string;
  timeoutMs?: number;
  allowNetwork?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

interface ResolvedGeminiTarget {
  endpoint: string;
  headers: Record<string, string>;
  model: string;
}

async function fetchMetadataAccessToken(timeoutMs = 1500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const payload: unknown = await res.json();
    return isRecord(payload) && isNonEmptyString(payload.access_token) ? payload.access_token : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveTarget(): Promise<ResolvedGeminiTarget | null> {
  const { apiKey, projectId, location, model } = getGeminiConfig();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (apiKey) {
    return {
      endpoint: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers,
      model,
    };
  }

  if (projectId) {
    const token = await fetchMetadataAccessToken();
    if (!token) return null;
    headers.Authorization = `Bearer ${token}`;
    return {
      endpoint: `https://${encodeURIComponent(location)}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
      headers,
      model,
    };
  }

  return null;
}

/** Wrap untrusted user text inside XML boundary markers to reduce prompt injection risk. */
export function wrapUntrustedUserQuery(rawPrompt: string): string {
  const sanitized = sanitizeUserPrompt(rawPrompt, 1200);
  return `<user_query>\n${sanitized}\n</user_query>`;
}

/** First element of `record[key]` if it is a non-empty array of objects. */
function firstRecordIn(record: unknown, key: string): Record<string, unknown> | null {
  if (!isRecord(record)) return null;
  const list = record[key];
  if (!Array.isArray(list)) return null;
  const first: unknown = list[0];
  return isRecord(first) ? first : null;
}

/** Extract `candidates[0].content.parts[0].text` from a generateContent response. */
export function extractCandidateText(payload: unknown): string | null {
  const candidate = firstRecordIn(payload, 'candidates');
  const part = firstRecordIn(candidate?.content, 'parts');
  return typeof part?.text === 'string' ? part.text : null;
}

async function invokeGeminiRaw(
  req: GeminiRequestBase,
  responseMimeType?: 'application/json'
): Promise<GeminiCallOutcome<string>> {
  if (req.allowNetwork === false) {
    return { ok: false, reason: 'unconfigured' };
  }

  const target = await resolveTarget();
  if (!target) {
    return { ok: false, reason: 'unconfigured' };
  }

  const timeoutMs = Math.max(1000, Math.min(12000, req.timeoutMs ?? 5500));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const bodyPayload: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: wrapUntrustedUserQuery(req.userPrompt) }] }],
      generationConfig: {
        temperature: req.temperature ?? 0.1,
        ...(req.maxOutputTokens ? { maxOutputTokens: req.maxOutputTokens } : {}),
        ...(responseMimeType ? { responseMimeType } : {}),
      },
    };

    if (req.systemInstruction) {
      bodyPayload.systemInstruction = { parts: [{ text: req.systemInstruction }] };
    }

    const res = await fetch(target.endpoint, {
      method: 'POST',
      headers: target.headers,
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, reason: 'http', status: res.status };
    }

    const json: unknown = await res.json();
    const text = extractCandidateText(json);
    if (!text) {
      return INVALID_OUTPUT;
    }

    return { ok: true, data: text, model: target.model };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, reason: 'timeout' };
    }
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Execute a grounded text completion and validate it before returning. */
export async function callGroundedGeminiText(
  req: GeminiRequestBase,
  isGrounded: (text: string) => boolean
): Promise<GeminiCallOutcome<string>> {
  const outcome = await invokeGeminiRaw(req);
  if (!outcome.ok) return outcome;
  if (!isGrounded(outcome.data)) {
    return INVALID_OUTPUT;
  }
  return outcome;
}

/** Execute a grounded structured JSON completion and validate parsed fields cleanly. */
export async function callGroundedGeminiJson<T>(
  req: GeminiRequestBase,
  parseAndValidate: (raw: unknown) => T | null
): Promise<GeminiCallOutcome<T>> {
  const outcome = await invokeGeminiRaw(req, 'application/json');
  if (!outcome.ok) return outcome;

  try {
    const parsed: unknown = JSON.parse(outcome.data);
    const validated = parseAndValidate(parsed);
    if (!validated) {
      return INVALID_OUTPUT;
    }
    return { ok: true, data: validated, model: outcome.model };
  } catch {
    return INVALID_OUTPUT;
  }
}
