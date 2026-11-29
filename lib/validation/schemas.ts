/**
 * Runtime Schema Validation & Narrowing Layer (Zero Unsafe Casts)
 *
 * Uses discriminated unions (`ValidationResult<T>`) and explicit type guards
 * across API boundaries and persisted browser state so untrusted JSON payloads
 * are validated cleanly before reaching calculation engines or AI callers.
 */

import type {
  CommuteModeId,
  ExerciseMode,
  FamilyMemberRole,
  MaskGrade,
  TwinScenarioInput,
} from '@/lib/exposure/digital-twin';
import type {
  BudgetTier,
  CookingSource,
  EnvelopeSealing,
  HomeLabInput,
} from '@/lib/home-lab/indoor-air-lab';
import type { RoutinePlannerInput } from '@/lib/planner/family-routine-planner';

export type BudgetBandInr = '0' | '500' | '3500' | '15000';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const VALID_FAMILY_ROLES: readonly FamilyMemberRole[] = [
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
];

export const VALID_COMMUTE_MODES: readonly CommuteModeId[] = [
  'transit-open',
  'private-car-open',
  'transit-ac',
  'metro-rail',
  'walk-cycle',
];

export const VALID_MASK_GRADES: readonly MaskGrade[] = [
  'none',
  'cloth-surgical',
  'kn95-kf94',
  'n95-fit',
];

export const VALID_BUDGET_BANDS_INR: readonly BudgetBandInr[] = ['0', '500', '3500', '15000'];
export const VALID_SEALING_MODES: readonly EnvelopeSealing[] = ['leaky', 'standard', 'tight'];
export const VALID_COOKING_SOURCES: readonly CookingSource[] = [
  'none',
  'electric-induction',
  'gas-unvented',
  'frying-incense',
];
export const VALID_BUDGET_TIERS: readonly BudgetTier[] = [
  'zero-cost',
  'budget-diy',
  'mid-hepa',
  'whole-home',
];
export const VALID_EXERCISE_MODES: readonly ExerciseMode[] = ['outdoor', 'indoor'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFamilyMemberRole(value: unknown): value is FamilyMemberRole {
  return typeof value === 'string' && VALID_FAMILY_ROLES.includes(value as FamilyMemberRole);
}

export function isCommuteModeId(value: unknown): value is CommuteModeId {
  return typeof value === 'string' && VALID_COMMUTE_MODES.includes(value as CommuteModeId);
}

export function isMaskGrade(value: unknown): value is MaskGrade {
  return typeof value === 'string' && VALID_MASK_GRADES.includes(value as MaskGrade);
}

export function isBudgetBandInr(value: unknown): value is BudgetBandInr {
  return typeof value === 'string' && VALID_BUDGET_BANDS_INR.includes(value as BudgetBandInr);
}

export function isEnvelopeSealing(value: unknown): value is EnvelopeSealing {
  return typeof value === 'string' && VALID_SEALING_MODES.includes(value as EnvelopeSealing);
}

export function isCookingSource(value: unknown): value is CookingSource {
  return typeof value === 'string' && VALID_COOKING_SOURCES.includes(value as CookingSource);
}

export function isBudgetTier(value: unknown): value is BudgetTier {
  return typeof value === 'string' && VALID_BUDGET_TIERS.includes(value as BudgetTier);
}

export function isExerciseMode(value: unknown): value is ExerciseMode {
  return typeof value === 'string' && VALID_EXERCISE_MODES.includes(value as ExerciseMode);
}

function readOptionalNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  fieldName: string,
  errors: Record<string, string>
): number {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors[fieldName] = `${fieldName} must be a finite number`;
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function sanitizeCityId(raw: unknown, fallback = 'delhi'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  return cleaned || fallback;
}

export interface ValidatedAqiQuery {
  cityId: string;
  mode: 'all' | 'single';
  refresh: boolean;
}

export function validateAqiQuery(searchParams: URLSearchParams): ValidationResult<ValidatedAqiQuery> {
  const rawMode = searchParams.get('mode') || 'all';
  if (rawMode !== 'all' && rawMode !== 'single') {
    return {
      ok: false,
      error: 'Invalid mode parameter',
      fieldErrors: { mode: 'mode must be "all" or "single"' },
    };
  }
  return {
    ok: true,
    data: {
      cityId: sanitizeCityId(searchParams.get('cityId') ?? searchParams.get('city'), 'delhi'),
      mode: rawMode,
      refresh: searchParams.get('refresh') === 'true',
    },
  };
}

export interface ValidatedAssistantRequest {
  message: string;
  cityId: string;
  profile?: FamilyMemberRole;
  budgetInr?: string;
}

export function validateAssistantRequest(
  body: unknown
): ValidationResult<ValidatedAssistantRequest> {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return {
      ok: false,
      error: 'Message is required',
      fieldErrors: { message: 'Message cannot be empty' },
    };
  }
  if (message.length > 1500) {
    return {
      ok: false,
      error: 'Message exceeds maximum length of 1500 characters',
      fieldErrors: { message: 'Maximum length is 1500 characters' },
    };
  }

  return {
    ok: true,
    data: {
      message,
      cityId: sanitizeCityId(body.cityId, 'delhi'),
      profile: isFamilyMemberRole(body.profile) ? body.profile : undefined,
      budgetInr: isBudgetBandInr(body.budgetInr) ? body.budgetInr : undefined,
    },
  };
}

export function validatePlannerRequest(body: unknown): ValidationResult<RoutinePlannerInput> {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const fieldErrors: Record<string, string> = {};
  const cityId = sanitizeCityId(body.cityId, 'delhi');
  const rawMembers = Array.isArray(body.members) ? body.members : ['adult', 'child'];
  const validMembers = rawMembers.filter(isFamilyMemberRole);
  const c = isRecord(body.constraints) ? body.constraints : {};

  const outdoorExerciseMinutes = readOptionalNumber(
    c.outdoorExerciseMinutes,
    45,
    0,
    240,
    'outdoorExerciseMinutes',
    fieldErrors
  );
  const morningRunHour =
    c.morningRunHour !== undefined
      ? Math.round(readOptionalNumber(c.morningRunHour, 7, 0, 23, 'morningRunHour', fieldErrors))
      : undefined;
  const commuteHour =
    c.commuteHour !== undefined
      ? Math.round(readOptionalNumber(c.commuteHour, 9, 0, 23, 'commuteHour', fieldErrors))
      : undefined;
  const childrenCount =
    c.childrenCount !== undefined
      ? Math.round(readOptionalNumber(c.childrenCount, 1, 0, 10, 'childrenCount', fieldErrors))
      : undefined;

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: 'Invalid planner parameters', fieldErrors };
  }

  return {
    ok: true,
    data: {
      cityId,
      members: validMembers.length > 0 ? validMembers : ['adult', 'child'],
      constraints: {
        schoolRun: typeof c.schoolRun === 'boolean' ? c.schoolRun : true,
        officeCommute: typeof c.officeCommute === 'boolean' ? c.officeCommute : true,
        commuteMode: isCommuteModeId(c.commuteMode) ? c.commuteMode : 'transit-ac',
        outdoorExerciseMinutes,
        hasHepaPurifier: typeof c.hasHepaPurifier === 'boolean' ? c.hasHepaPurifier : true,
        availableMask: isMaskGrade(c.availableMask) ? c.availableMask : 'kn95-kf94',
        naturalVentilationPreferred:
          typeof c.naturalVentilationPreferred === 'boolean'
            ? c.naturalVentilationPreferred
            : false,
        monthlyBudgetInr: isBudgetBandInr(c.monthlyBudgetInr) ? c.monthlyBudgetInr : undefined,
        morningRunHour,
        commuteHour,
        childrenCount,
      },
    },
  };
}

export interface ValidatedTwinRequest {
  cityId: string;
  input: TwinScenarioInput;
}

export function validateTwinRequest(body: unknown): ValidationResult<ValidatedTwinRequest> {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const fieldErrors: Record<string, string> = {};
  const b = isRecord(body.baseline) ? body.baseline : {};
  const i = isRecord(body.intervention) ? body.intervention : {};

  const baselineExerciseHour = Math.round(
    readOptionalNumber(b.outdoorExerciseHour, 7, 0, 23, 'baseline.outdoorExerciseHour', fieldErrors)
  );
  const baselineDuration = readOptionalNumber(
    b.outdoorExerciseDurationHours,
    1,
    0,
    4,
    'baseline.outdoorExerciseDurationHours',
    fieldErrors
  );
  const baselineCommuteHours = readOptionalNumber(
    b.commuteHoursPerDay,
    2,
    0,
    4,
    'baseline.commuteHoursPerDay',
    fieldErrors
  );

  const intExerciseHour = Math.round(
    readOptionalNumber(i.outdoorExerciseHour, 15, 0, 23, 'intervention.outdoorExerciseHour', fieldErrors)
  );
  const intDuration = readOptionalNumber(
    i.outdoorExerciseDurationHours,
    1,
    0,
    4,
    'intervention.outdoorExerciseDurationHours',
    fieldErrors
  );
  const intCommuteHours = readOptionalNumber(
    i.commuteHoursPerDay,
    2,
    0,
    4,
    'intervention.commuteHoursPerDay',
    fieldErrors
  );
  const hepaRoomEfficiency = readOptionalNumber(
    i.hepaRoomEfficiency,
    0.68,
    0,
    0.95,
    'intervention.hepaRoomEfficiency',
    fieldErrors
  );

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: 'Invalid exposure simulation request', fieldErrors };
  }

  return {
    ok: true,
    data: {
      cityId: sanitizeCityId(body.cityId, 'delhi'),
      input: {
        profile: isFamilyMemberRole(body.profile) ? body.profile : 'adult',
        baseline: {
          outdoorExerciseHour: baselineExerciseHour,
          outdoorExerciseDurationHours: baselineDuration,
          exerciseMode: isExerciseMode(b.exerciseMode) ? b.exerciseMode : 'outdoor',
          commuteHoursPerDay: baselineCommuteHours,
          commuteMode: isCommuteModeId(b.commuteMode) ? b.commuteMode : 'transit-open',
          commuteMask: isMaskGrade(b.commuteMask) ? b.commuteMask : 'none',
          homeVentilation:
            b.homeVentilation === 'home-closed-windows'
              ? 'home-closed-windows'
              : 'home-open-windows',
          homeHepaActive: typeof b.homeHepaActive === 'boolean' ? b.homeHepaActive : false,
        },
        intervention: {
          outdoorExerciseHour: intExerciseHour,
          outdoorExerciseDurationHours: intDuration,
          exerciseMode: isExerciseMode(i.exerciseMode) ? i.exerciseMode : 'outdoor',
          commuteHoursPerDay: intCommuteHours,
          commuteMode: isCommuteModeId(i.commuteMode) ? i.commuteMode : 'metro-rail',
          commuteMask: isMaskGrade(i.commuteMask) ? i.commuteMask : 'kn95-kf94',
          homeVentilation:
            i.homeVentilation === 'home-open-windows'
              ? 'home-open-windows'
              : 'home-closed-windows',
          homeHepaActive: typeof i.homeHepaActive === 'boolean' ? i.homeHepaActive : true,
          hepaRoomEfficiency,
        },
      },
    },
  };
}

export function validateHomeLabRequest(body: unknown): ValidationResult<HomeLabInput> {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const fieldErrors: Record<string, string> = {};
  const outdoorPm25 = readOptionalNumber(body.outdoorPm25, 110, 1, 1000, 'outdoorPm25', fieldErrors);
  const roomAreaM2 = readOptionalNumber(body.roomAreaM2, 20, 4, 250, 'roomAreaM2', fieldErrors);
  const ceilingHeightM = readOptionalNumber(
    body.ceilingHeightM,
    2.8,
    2,
    6,
    'ceilingHeightM',
    fieldErrors
  );
  const targetAch = readOptionalNumber(body.targetAch, 5, 2, 10, 'targetAch', fieldErrors);

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: 'Failed to calculate Home Air Lab scenario', fieldErrors };
  }

  return {
    ok: true,
    data: {
      outdoorPm25,
      roomAreaM2,
      ceilingHeightM,
      sealing: isEnvelopeSealing(body.sealing) ? body.sealing : 'standard',
      cookingSource: isCookingSource(body.cookingSource)
        ? body.cookingSource
        : 'electric-induction',
      budgetTier: isBudgetTier(body.budgetTier) ? body.budgetTier : 'mid-hepa',
      targetAch,
    },
  };
}

export interface ValidatedProfileRequest {
  householdKey: string;
  defaultCityId: string;
  members: FamilyMemberRole[];
  constraints: Record<string, unknown>;
}

export function validateProfileRequest(
  body: unknown
): ValidationResult<ValidatedProfileRequest> {
  if (!isRecord(body)) {
    return { ok: false, error: 'Request body must be a JSON object' };
  }

  const rawKey =
    typeof body.householdKey === 'string' && body.householdKey.trim()
      ? body.householdKey.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80)
      : 'default-household';

  const rawMembers = Array.isArray(body.members) ? body.members : ['adult', 'child'];
  const members = rawMembers.filter(isFamilyMemberRole);

  return {
    ok: true,
    data: {
      householdKey: rawKey || 'default-household',
      defaultCityId: sanitizeCityId(body.defaultCityId, 'delhi'),
      members: members.length > 0 ? members : ['adult', 'child'],
      constraints: isRecord(body.constraints) ? body.constraints : {},
    },
  };
}
