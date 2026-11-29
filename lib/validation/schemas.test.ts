import { describe, expect, it } from 'vitest';
import {
  validateAqiQuery,
  validateAssistantRequest,
  validateHomeLabRequest,
  validatePlannerRequest,
  validateProfileRequest,
  validateTwinRequest,
} from './schemas';

describe('API Runtime Validation Schemas', () => {
  it('validates /api/aqi query parameters and rejects unknown mode', () => {
    const ok = validateAqiQuery(new URLSearchParams('cityId=New-Delhi!@#&mode=single&refresh=true'));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.cityId).toBe('new-delhi');
      expect(ok.data.mode).toBe('single');
      expect(ok.data.refresh).toBe(true);
    }

    const bad = validateAqiQuery(new URLSearchParams('mode=invalid'));
    expect(bad.ok).toBe(false);
  });

  it('validates /api/assistant body and rejects empty or oversized messages', () => {
    expect(validateAssistantRequest(null).ok).toBe(false);
    expect(validateAssistantRequest({ message: '   ' }).ok).toBe(false);
    expect(validateAssistantRequest({ message: 'a'.repeat(1501) }).ok).toBe(false);

    const valid = validateAssistantRequest({
      message: 'Should I run today?',
      cityId: 'delhi',
      profile: 'senior',
      budgetInr: '500',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.profile).toBe('senior');
      expect(valid.data.budgetInr).toBe('500');
    }
  });

  it('validates /api/planner constraints with safe fallbacks and rejects NaN numbers', () => {
    const valid = validatePlannerRequest({
      cityId: 'delhi',
      members: ['adult', 'unknown-role'],
      constraints: {
        monthlyBudgetInr: '500',
        morningRunHour: 7,
        commuteHour: 9,
      },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.members).toEqual(['adult']);
      expect(valid.data.constraints.monthlyBudgetInr).toBe('500');
    }

    const bad = validatePlannerRequest({
      constraints: { outdoorExerciseMinutes: Number.NaN },
    });
    expect(bad.ok).toBe(false);
  });

  it('validates /api/twin inputs and clamps out-of-range durations', () => {
    const valid = validateTwinRequest({
      cityId: 'lahore',
      profile: 'child',
      baseline: { exerciseMode: 'outdoor', commuteHoursPerDay: 99 },
      intervention: { exerciseMode: 'indoor', hepaRoomEfficiency: 0.72 },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.input.baseline.commuteHoursPerDay).toBe(4);
      expect(valid.data.input.intervention.exerciseMode).toBe('indoor');
    }

    const bad = validateTwinRequest({
      baseline: { outdoorExerciseHour: 'invalid' },
    });
    expect(bad.ok).toBe(false);
  });

  it('validates /api/home-lab inputs and /api/profile payloads', () => {
    const lab = validateHomeLabRequest({
      outdoorPm25: 140,
      roomAreaM2: 24,
      budgetTier: 'budget-diy',
    });
    expect(lab.ok).toBe(true);
    if (lab.ok) {
      expect(lab.data.budgetTier).toBe('budget-diy');
      expect(lab.data.ceilingHeightM).toBe(2.8);
    }

    expect(validateHomeLabRequest({ roomAreaM2: Number.NaN }).ok).toBe(false);

    const profile = validateProfileRequest({
      householdKey: 'family_123!',
      defaultCityId: 'Tokyo',
      members: ['toddler', 'invalid'],
    });
    expect(profile.ok).toBe(true);
    if (profile.ok) {
      expect(profile.data.householdKey).toBe('family_123');
      expect(profile.data.defaultCityId).toBe('tokyo');
      expect(profile.data.members).toEqual(['toddler']);
    }
  });
});
