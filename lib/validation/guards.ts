/**
 * Dependency-free runtime type guards for untrusted JSON (API bodies, provider
 * responses, localStorage, model output). Kept import-free so any layer —
 * domain, adapters, or UI — can use them without creating import cycles.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/** Build a type guard for a closed set of string literals. */
export function isOneOf<T extends string>(allowed: readonly T[]) {
  return (value: unknown): value is T =>
    typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

/** Read `record[key]` as a finite number, or `undefined` if absent/invalid. */
export function readFiniteNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return isFiniteNumber(value) ? value : undefined;
}

/** Read `record[key]` as an array of finite numbers (non-numeric entries become `undefined`). */
export function readNumberArray(record: Record<string, unknown>, key: string): (number | undefined)[] | undefined {
  const value = record[key];
  if (!Array.isArray(value)) return undefined;
  return value.map((v: unknown) => (isFiniteNumber(v) ? v : undefined));
}

/** Clamp `value` into [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
