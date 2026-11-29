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
import { isOneOf, isRecord } from './guards';

export { isRecord };

export type BudgetBandInr = '0' | '500' | '3500' | '15000';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

const OBJECT_BODY_REQUIRED = 'Request body must be a JSON object';
const DEFAULT_CITY_ID = 'delhi';
const DEFAULT_HOUSEHOLD_KEY = 'default-household';
const DEFAULT_MEMBERS: FamilyMemberRole[] = ['adult', 'child'];

export const isFamilyMemberRole = isOneOf<FamilyMemberRole>([
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
]);
export const isCommuteModeId = isOneOf<CommuteModeId>([
  'transit-open',
  'private-car-open',
  'transit-ac',
  'metro-rail',
  'walk-cycle',
]);
export const isMaskGrade = isOneOf<MaskGrade>(['none', 'cloth-surgical', 'kn95-kf94', 'n95-fit']);
export const isBudgetBandInr = isOneOf<BudgetBandInr>(['0', '500', '3500', '15000']);
export const isEnvelopeSealing = isOneOf<EnvelopeSealing>(['leaky', 'standard', 'tight']);
export const isCookingSource = isOneOf<CookingSource>(['none', 'electric-induction', 'gas-unvented', 'frying-incense']);
export const isBudgetTier = isOneOf<BudgetTier>(['zero-cost', 'budget-diy', 'mid-hepa', 'whole-home']);
export const isExerciseMode = isOneOf<ExerciseMode>(['outdoor', 'indoor']);
export const isHomeVentilation = isOneOf<TwinScenarioInput['baseline']['homeVentilation']>([
  'home-open-windows',
  'home-closed-windows',
]);

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Strip a household key to a safe storage identifier, or fall back to the shared default. */
export function sanitizeHouseholdKey(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_HOUSEHOLD_KEY;
  return raw.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80) || DEFAULT_HOUSEHOLD_KEY;
}

function sanitizeMembers(raw: unknown): FamilyMemberRole[] {
  const valid = Array.isArray(raw) ? raw.filter(isFamilyMemberRole) : [];
  return valid.length > 0 ? valid : [...DEFAULT_MEMBERS];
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

/** Like `readOptionalNumber`, but keeps "absent" as `undefined` and rounds present values. */
function readOptionalRoundedNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  fieldName: string,
  errors: Record<string, string>
): number | undefined {
  if (value === undefined) return undefined;
  return Math.round(readOptionalNumber(value, fallback, min, max, fieldName, errors));
}

function sanitizeCityId(raw: unknown, fallback = DEFAULT_CITY_ID): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  return cleaned || fallback;
}

function hasErrors(fieldErrors: Record<string, string>): boolean {
  return Object.keys(fieldErrors).length > 0;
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
      cityId: sanitizeCityId(searchParams.get('cityId') ?? searchParams.get('city')),
      mode: rawMode,
      refresh: searchParams.get('refresh') === 'true',
    },
  };
}

export const MAX_ASSISTANT_REQUEST_CHARS = 1500;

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
    return { ok: false, error: OBJECT_BODY_REQUIRED };
  }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return {
      ok: false,
      error: 'Message is required',
      fieldErrors: { message: 'Message cannot be empty' },
    };
  }
  if (message.length > MAX_ASSISTANT_REQUEST_CHARS) {
    return {
      ok: false,
      error: `Message exceeds maximum length of ${MAX_ASSISTANT_REQUEST_CHARS} characters`,
      fieldErrors: { message: `Maximum length is ${MAX_ASSISTANT_REQUEST_CHARS} characters` },
    };
  }

  return {
    ok: true,
    data: {
      message,
      cityId: sanitizeCityId(body.cityId),
      profile: isFamilyMemberRole(body.profile) ? body.profile : undefined,
      budgetInr: isBudgetBandInr(body.budgetInr) ? body.budgetInr : undefined,
    },
  };
}

export function validatePlannerRequest(body: unknown): ValidationResult<RoutinePlannerInput> {
  if (!isRecord(body)) {
    return { ok: false, error: OBJECT_BODY_REQUIRED };
  }

  const fieldErrors: Record<string, string> = {};
  const c = isRecord(body.constraints) ? body.constraints : {};
  const outdoorExerciseMinutes = readOptionalNumber(
    c.outdoorExerciseMinutes,
    45,
    0,
    240,
    'outdoorExerciseMinutes',
    fieldErrors
  );
  const morningRunHour = readOptionalRoundedNumber(c.morningRunHour, 7, 0, 23, 'morningRunHour', fieldErrors);
  const commuteHour = readOptionalRoundedNumber(c.commuteHour, 9, 0, 23, 'commuteHour', fieldErrors);
  const childrenCount = readOptionalRoundedNumber(c.childrenCount, 1, 0, 10, 'childrenCount', fieldErrors);

  if (hasErrors(fieldErrors)) {
    return { ok: false, error: 'Invalid planner parameters', fieldErrors };
  }

  return {
    ok: true,
    data: {
      cityId: sanitizeCityId(body.cityId),
      members: sanitizeMembers(body.members),
      constraints: {
        schoolRun: readBoolean(c.schoolRun, true),
        officeCommute: readBoolean(c.officeCommute, true),
        commuteMode: isCommuteModeId(c.commuteMode) ? c.commuteMode : 'transit-ac',
        outdoorExerciseMinutes,
        hasHepaPurifier: readBoolean(c.hasHepaPurifier, true),
        availableMask: isMaskGrade(c.availableMask) ? c.availableMask : 'kn95-kf94',
        naturalVentilationPreferred: readBoolean(c.naturalVentilationPreferred, false),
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

type TwinRoutineConfig = TwinScenarioInput['baseline'];

/** Defaults that distinguish the "current routine" from the "adjusted routine". */
interface TwinRoutineDefaults {
  outdoorExerciseHour: number;
  commuteMode: CommuteModeId;
  commuteMask: MaskGrade;
  homeVentilation: TwinRoutineConfig['homeVentilation'];
  homeHepaActive: boolean;
  readHepaEfficiency: boolean;
}

const BASELINE_DEFAULTS: TwinRoutineDefaults = {
  outdoorExerciseHour: 7,
  commuteMode: 'transit-open',
  commuteMask: 'none',
  homeVentilation: 'home-open-windows',
  homeHepaActive: false,
  readHepaEfficiency: false,
};

const INTERVENTION_DEFAULTS: TwinRoutineDefaults = {
  outdoorExerciseHour: 15,
  commuteMode: 'metro-rail',
  commuteMask: 'kn95-kf94',
  homeVentilation: 'home-closed-windows',
  homeHepaActive: true,
  readHepaEfficiency: true,
};

function readHomeVentilation(
  value: unknown,
  fallback: TwinRoutineConfig['homeVentilation']
): TwinRoutineConfig['homeVentilation'] {
  return isHomeVentilation(value) ? value : fallback;
}

function readTwinRoutine(
  raw: unknown,
  prefix: 'baseline' | 'intervention',
  defaults: TwinRoutineDefaults,
  errors: Record<string, string>
): TwinRoutineConfig {
  const r = isRecord(raw) ? raw : {};
  const routine: TwinRoutineConfig = {
    outdoorExerciseHour: Math.round(
      readOptionalNumber(r.outdoorExerciseHour, defaults.outdoorExerciseHour, 0, 23, `${prefix}.outdoorExerciseHour`, errors)
    ),
    outdoorExerciseDurationHours: readOptionalNumber(
      r.outdoorExerciseDurationHours,
      1,
      0,
      4,
      `${prefix}.outdoorExerciseDurationHours`,
      errors
    ),
    exerciseMode: isExerciseMode(r.exerciseMode) ? r.exerciseMode : 'outdoor',
    commuteHoursPerDay: readOptionalNumber(r.commuteHoursPerDay, 2, 0, 4, `${prefix}.commuteHoursPerDay`, errors),
    commuteMode: isCommuteModeId(r.commuteMode) ? r.commuteMode : defaults.commuteMode,
    commuteMask: isMaskGrade(r.commuteMask) ? r.commuteMask : defaults.commuteMask,
    homeVentilation: readHomeVentilation(r.homeVentilation, defaults.homeVentilation),
    homeHepaActive: readBoolean(r.homeHepaActive, defaults.homeHepaActive),
  };
  if (defaults.readHepaEfficiency) {
    routine.hepaRoomEfficiency = readOptionalNumber(
      r.hepaRoomEfficiency,
      0.68,
      0,
      0.95,
      `${prefix}.hepaRoomEfficiency`,
      errors
    );
  }
  return routine;
}

export function validateTwinRequest(body: unknown): ValidationResult<ValidatedTwinRequest> {
  if (!isRecord(body)) {
    return { ok: false, error: OBJECT_BODY_REQUIRED };
  }

  const fieldErrors: Record<string, string> = {};
  const baseline = readTwinRoutine(body.baseline, 'baseline', BASELINE_DEFAULTS, fieldErrors);
  const intervention = readTwinRoutine(body.intervention, 'intervention', INTERVENTION_DEFAULTS, fieldErrors);

  if (hasErrors(fieldErrors)) {
    return { ok: false, error: 'Invalid exposure simulation request', fieldErrors };
  }

  return {
    ok: true,
    data: {
      cityId: sanitizeCityId(body.cityId),
      input: {
        profile: isFamilyMemberRole(body.profile) ? body.profile : 'adult',
        baseline,
        intervention,
      },
    },
  };
}

export function validateHomeLabRequest(body: unknown): ValidationResult<HomeLabInput> {
  if (!isRecord(body)) {
    return { ok: false, error: OBJECT_BODY_REQUIRED };
  }

  const fieldErrors: Record<string, string> = {};
  const outdoorPm25 = readOptionalNumber(body.outdoorPm25, 110, 1, 1000, 'outdoorPm25', fieldErrors);
  const roomAreaM2 = readOptionalNumber(body.roomAreaM2, 20, 4, 250, 'roomAreaM2', fieldErrors);
  const ceilingHeightM = readOptionalNumber(body.ceilingHeightM, 2.8, 2, 6, 'ceilingHeightM', fieldErrors);
  const targetAch = readOptionalNumber(body.targetAch, 5, 2, 10, 'targetAch', fieldErrors);

  if (hasErrors(fieldErrors)) {
    return { ok: false, error: 'Failed to calculate Home Air Lab scenario', fieldErrors };
  }

  return {
    ok: true,
    data: {
      outdoorPm25,
      roomAreaM2,
      ceilingHeightM,
      sealing: isEnvelopeSealing(body.sealing) ? body.sealing : 'standard',
      cookingSource: isCookingSource(body.cookingSource) ? body.cookingSource : 'electric-induction',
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
    return { ok: false, error: OBJECT_BODY_REQUIRED };
  }

  return {
    ok: true,
    data: {
      householdKey: sanitizeHouseholdKey(body.householdKey),
      defaultCityId: sanitizeCityId(body.defaultCityId),
      members: sanitizeMembers(body.members),
      constraints: isRecord(body.constraints) ? body.constraints : {},
    },
  };
}
