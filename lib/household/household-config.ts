/**
 * Household configuration model: defaults, hydration from untrusted storage,
 * and member toggling. Pure functions — no React, no browser APIs — so the
 * rules that protect persisted state are unit-testable.
 */

import type { CommuteModeId, FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';
import type { RoutinePlannerInput } from '@/lib/planner/family-routine-planner';
import { clamp, isFiniteNumber, isRecord } from '@/lib/validation/guards';
import {
  isBudgetBandInr,
  isCommuteModeId,
  isFamilyMemberRole,
  isMaskGrade,
  type BudgetBandInr,
} from '@/lib/validation/schemas';

export type { BudgetBandInr };

export interface HouseholdConfig {
  presetName?: string;
  members: FamilyMemberRole[];
  /** Number of children represented in the household (supports "two children" etc.) */
  childrenCount: number;
  schoolRun: boolean;
  officeCommute: boolean;
  commuteMode: CommuteModeId;
  outdoorExerciseMinutes: number;
  morningRunHour: number;
  commuteHour: number;
  hasHepaPurifier: boolean;
  availableMask: MaskGrade;
  naturalVentilationPreferred: boolean;
  monthlyBudgetInr: BudgetBandInr;
}

export const DEFAULT_HOUSEHOLD: HouseholdConfig = {
  presetName: 'Family household',
  members: ['adult', 'child', 'senior'],
  childrenCount: 1,
  schoolRun: true,
  officeCommute: true,
  commuteMode: 'transit-ac',
  outdoorExerciseMinutes: 45,
  morningRunHour: 7,
  commuteHour: 9,
  hasHepaPurifier: true,
  availableMask: 'kn95-kf94',
  naturalVentilationPreferred: false,
  monthlyBudgetInr: '15000',
};

type BooleanKey = {
  [K in keyof HouseholdConfig]-?: HouseholdConfig[K] extends boolean ? K : never;
}[keyof HouseholdConfig];

const BOOLEAN_FIELDS: readonly BooleanKey[] = [
  'schoolRun',
  'officeCommute',
  'hasHepaPurifier',
  'naturalVentilationPreferred',
];

type IntegerKey = 'childrenCount' | 'outdoorExerciseMinutes' | 'morningRunHour' | 'commuteHour';

/** Integer fields and their allowed [min, max] range. */
const INTEGER_FIELDS: readonly (readonly [IntegerKey, min: number, max: number])[] = [
  ['childrenCount', 0, 10],
  ['outdoorExerciseMinutes', 0, 240],
  ['morningRunHour', 0, 23],
  ['commuteHour', 0, 23],
];

const MAX_PRESET_NAME_CHARS = 80;

/**
 * Turn untrusted persisted JSON into a safe partial config. Unknown keys and
 * invalid values are dropped (not coerced), numbers are rounded and clamped,
 * and duplicate members are removed. Returns `null` for non-objects.
 */
export function sanitizeHouseholdPatch(raw: unknown): Partial<HouseholdConfig> | null {
  if (!isRecord(raw)) return null;
  const patch: Partial<HouseholdConfig> = {};

  if (typeof raw.presetName === 'string') patch.presetName = raw.presetName.slice(0, MAX_PRESET_NAME_CHARS);
  if (Array.isArray(raw.members)) {
    const valid = raw.members.filter(isFamilyMemberRole);
    if (valid.length > 0) patch.members = Array.from(new Set(valid));
  }
  for (const key of BOOLEAN_FIELDS) {
    const value = raw[key];
    if (typeof value === 'boolean') patch[key] = value;
  }
  for (const [key, min, max] of INTEGER_FIELDS) {
    const value = raw[key];
    if (isFiniteNumber(value)) patch[key] = clamp(Math.round(value), min, max);
  }
  if (isCommuteModeId(raw.commuteMode)) patch.commuteMode = raw.commuteMode;
  if (isMaskGrade(raw.availableMask)) patch.availableMask = raw.availableMask;
  if (isBudgetBandInr(raw.monthlyBudgetInr)) patch.monthlyBudgetInr = raw.monthlyBudgetInr;

  return patch;
}

/** The planner request derived from a household (used by the screen and the API call). */
export function householdToPlannerInput(cityId: string, household: HouseholdConfig): RoutinePlannerInput {
  return {
    cityId,
    members: household.members,
    constraints: {
      schoolRun: household.schoolRun,
      officeCommute: household.officeCommute,
      commuteMode: household.commuteMode,
      outdoorExerciseMinutes: household.outdoorExerciseMinutes,
      hasHepaPurifier: household.hasHepaPurifier,
      availableMask: household.availableMask,
      naturalVentilationPreferred: household.naturalVentilationPreferred,
      monthlyBudgetInr: household.monthlyBudgetInr,
      morningRunHour: household.morningRunHour,
      commuteHour: household.commuteHour,
      childrenCount: household.childrenCount,
    },
  };
}

/** Add or remove a member; the last remaining member can never be removed. */
export function toggleMember(members: readonly FamilyMemberRole[], role: FamilyMemberRole): FamilyMemberRole[] {
  if (!members.includes(role)) return [...members, role];
  if (members.length <= 1) return [...members];
  return members.filter((m) => m !== role);
}
