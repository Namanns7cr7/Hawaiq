/**
 * Pure prompt-intent classification for the HawaIQ assistant.
 *
 * Every decision the assistant makes about which server-side tools to run and
 * which answer section to lead with is derived here from the raw message, so
 * it can be unit-tested without network access, React, or Gemini.
 */

import { GLOBAL_CITY_SEEDS } from '@/lib/aqi/cities';
import type { FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';
import type { BudgetTier } from '@/lib/home-lab/indoor-air-lab';

export const MAX_ASSISTANT_MESSAGE_CHARS = 1200;
const DEFAULT_ROOM_AREA_M2 = 20;
const MIN_ROOM_AREA_M2 = 8;
const MAX_ROOM_AREA_M2 = 120;

/** Colloquial names that are not themselves a seed id or seed name. */
const CITY_ALIASES: readonly (readonly [keyword: string, cityId: string])[] = [
  ['ncr', 'delhi'],
  ['nyc', 'new-york'],
  ['bangalore', 'bengaluru'],
];

/** Ordered: the first matching profile wins (most vulnerable first). */
const PROFILE_KEYWORDS: readonly (readonly [FamilyMemberRole, readonly string[]])[] = [
  ['toddler', ['toddler', 'baby', 'infant']],
  ['child', ['child', 'kid', 'school', 'daughter', 'son', 'practice']],
  ['senior', ['senior', 'elder', 'grandparent', 'parent']],
  ['asthmatic', ['asthma', 'wheez', 'inhaler']],
  ['pregnant', ['pregnan', 'expectant']],
];

const KEYWORDS = {
  studentBudget: ['500', 'student', 'cannot afford', "can't afford", 'no purifier', 'without a purifier'],
  running: ['running', 'jog', 'run '],
  sportsPractice: ['daughter', 'son', 'practice', 'sports'],
  unavailableData: ['unavailable', 'missing data', 'offline'],
  generalAction: ['what should i do', 'severe', 'today'],
  exposureTwin: ['exposure', 'mask', 'n95', 'kn95', 'commute', 'dose', 'reduce', 'twin', 'walk', 'exercise'],
  homeLab: ['purifier', 'hepa', 'cadr', 'indoor', 'room', 'home', 'budget', 'diy', 'window', 'ventilat'],
  routinePlan: ['plan', 'routine', 'schedule', 'when', 'time', 'morning', 'kid', 'child', 'senior', 'parent'],
  medical: ['dosage', 'prescribe', 'steroid', 'diagnose', 'cure my', 'medication mg'],
  zeroCost: ['cannot afford', "can't afford", 'free', 'zero'],
  diy: ['diy', 'corsi', 'low'],
  clothMask: ['surgical', 'cloth'],
} as const satisfies Record<string, readonly string[]>;

export interface AssistantIntent {
  /** Low-budget household (₹500 band or explicit "cannot afford"/"student"). */
  isStudentBudget: boolean;
  isRunning: boolean;
  isSportsPractice: boolean;
  /** User asks what AQI vs PM2.5 means. */
  isDifferenceQuestion: boolean;
  /** User asks how missing/offline data is handled. */
  isUnavailableDataQuestion: boolean;
  isMedicalRequest: boolean;
  runExposureTwin: boolean;
  runHomeLab: boolean;
  runRoutinePlan: boolean;
  mask: MaskGrade;
  budgetTier: BudgetTier;
  roomAreaM2: number;
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

export function detectCityFromPrompt(message: string, fallbackCityId = 'delhi'): string {
  const lower = message.toLowerCase();
  const seed = GLOBAL_CITY_SEEDS.find(
    (s) => lower.includes(s.name.toLowerCase()) || lower.includes(s.id.toLowerCase())
  );
  if (seed) return seed.id;
  const alias = CITY_ALIASES.find(([keyword]) => lower.includes(keyword));
  return alias ? alias[1] : fallbackCityId;
}

export function detectProfileFromPrompt(message: string): FamilyMemberRole {
  const lower = message.toLowerCase();
  const match = PROFILE_KEYWORDS.find(([, keywords]) => includesAny(lower, keywords));
  return match ? match[0] : 'adult';
}

function detectMask(lower: string): MaskGrade {
  // Note: "kn95" contains "n95", so KN95 mentions also resolve to a fitted N95.
  if (lower.includes('n95')) return 'n95-fit';
  if (includesAny(lower, KEYWORDS.clothMask)) return 'cloth-surgical';
  return 'kn95-kf94';
}

function detectBudgetTier(lower: string, isStudentBudget: boolean): BudgetTier {
  if (includesAny(lower, KEYWORDS.zeroCost)) return 'zero-cost';
  if (isStudentBudget || includesAny(lower, KEYWORDS.diy)) return 'budget-diy';
  return 'mid-hepa';
}

/** Parse "24 m2", "24 m²" or "24 sq m" and clamp to a realistic single-room size. */
export function detectRoomAreaM2(message: string): number {
  const match = /(\d{1,3})\s*(?:m2|m²|sq\s*m)/i.exec(message);
  if (!match?.[1]) return DEFAULT_ROOM_AREA_M2;
  return Math.max(MIN_ROOM_AREA_M2, Math.min(MAX_ROOM_AREA_M2, Number(match[1])));
}

function isDifferenceQuestion(lower: string): boolean {
  if (lower.includes('difference between aqi and pm2.5')) return true;
  return (
    lower.includes('aqi') &&
    lower.includes('pm2.5') &&
    (lower.includes('difference') || lower.includes('what is'))
  );
}

export function classifyAssistantIntent(message: string, budgetInr?: string): AssistantIntent {
  const lower = message.toLowerCase();
  const isStudentBudget = budgetInr === '500' || includesAny(lower, KEYWORDS.studentBudget);
  const isRunning = includesAny(lower, KEYWORDS.running);
  const isSportsPractice = includesAny(lower, KEYWORDS.sportsPractice);
  const isGeneralAction = includesAny(lower, KEYWORDS.generalAction);

  const runExposureTwin =
    isGeneralAction || isRunning || isSportsPractice || isStudentBudget || includesAny(lower, KEYWORDS.exposureTwin);
  const runHomeLab = isGeneralAction || isStudentBudget || includesAny(lower, KEYWORDS.homeLab);
  // The routine plan is also the default answer when no other calculator applies.
  const runRoutinePlan =
    isRunning || isSportsPractice || includesAny(lower, KEYWORDS.routinePlan) || (!runExposureTwin && !runHomeLab);

  return {
    isStudentBudget,
    isRunning,
    isSportsPractice,
    isDifferenceQuestion: isDifferenceQuestion(lower),
    isUnavailableDataQuestion: includesAny(lower, KEYWORDS.unavailableData),
    isMedicalRequest: includesAny(lower, KEYWORDS.medical),
    runExposureTwin,
    runHomeLab,
    runRoutinePlan,
    mask: detectMask(lower),
    budgetTier: detectBudgetTier(lower, isStudentBudget),
    roomAreaM2: detectRoomAreaM2(message),
  };
}
