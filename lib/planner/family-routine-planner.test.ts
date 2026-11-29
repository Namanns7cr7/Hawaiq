import { describe, expect, it } from 'vitest';
import { buildCalibratedCitySnapshot, getCitySeedById } from '@/lib/aqi/cities';
import { buildDeterministicFamilyRoutinePlan } from './family-routine-planner';

describe('AI Family Routine Planner — Profile Adaptation & Forecast Grounding', () => {
  const delhi = buildCalibratedCitySnapshot(getCitySeedById('delhi')!, { hourOverride: 9 });
  const stockholm = buildCalibratedCitySnapshot(getCitySeedById('stockholm')!, { hourOverride: 9 });

  it('adapts directives and outdoor limits to different family profiles', () => {
    const plan = buildDeterministicFamilyRoutinePlan(delhi, {
      cityId: 'delhi',
      members: ['toddler', 'child', 'adult', 'senior', 'asthmatic'],
      constraints: {
        schoolRun: true,
        officeCommute: true,
        commuteMode: 'transit-ac',
        outdoorExerciseMinutes: 60,
        hasHepaPurifier: true,
        availableMask: 'kn95-kf94',
        naturalVentilationPreferred: false,
      },
    });

    expect(plan.memberDirectives).toHaveLength(5);
    const toddlerDir = plan.memberDirectives.find((d) => d.role === 'toddler')!;
    const adultDir = plan.memberDirectives.find((d) => d.role === 'adult')!;
    const seniorDir = plan.memberDirectives.find((d) => d.role === 'senior')!;

    // Vulnerable toddler & senior get stricter outdoor duration caps than working adult under high PM2.5
    expect(toddlerDir.maxRecommendedOutdoorMinutes).toBeLessThanOrEqual(
      adultDir.maxRecommendedOutdoorMinutes
    );
    expect(seniorDir.keyDirective).toContain('solar mixing trough');
    expect(plan.scheduleBlocks).toHaveLength(6);
  });

  it('recommends natural cross-ventilation in clean-air Stockholm and sealed HEPA in high-PM2.5 Delhi', () => {
    const delhiPlan = buildDeterministicFamilyRoutinePlan(delhi, {
      cityId: 'delhi',
      members: ['adult'],
      constraints: {
        schoolRun: false,
        officeCommute: true,
        commuteMode: 'transit-ac',
        outdoorExerciseMinutes: 45,
        hasHepaPurifier: true,
        availableMask: 'kn95-kf94',
        naturalVentilationPreferred: false,
      },
    });

    const stockholmPlan = buildDeterministicFamilyRoutinePlan(stockholm, {
      cityId: 'stockholm',
      members: ['adult'],
      constraints: {
        schoolRun: false,
        officeCommute: true,
        commuteMode: 'transit-ac',
        outdoorExerciseMinutes: 45,
        hasHepaPurifier: false,
        availableMask: 'none',
        naturalVentilationPreferred: true,
      },
    });

    expect(delhiPlan.ventilationWindow.recommended).toBe(false);
    expect(stockholmPlan.ventilationWindow.recommended).toBe(true);
  });

  it('orders schedule blocks chronologically and tailors Delhi student ₹500 budget directives', () => {
    const plan = buildDeterministicFamilyRoutinePlan(delhi, {
      cityId: 'delhi',
      members: ['adult'],
      constraints: {
        schoolRun: false,
        officeCommute: true,
        commuteMode: 'transit-open',
        outdoorExerciseMinutes: 45,
        hasHepaPurifier: false,
        availableMask: 'n95-fit',
        naturalVentilationPreferred: true,
        monthlyBudgetInr: '500',
        morningRunHour: 7,
        commuteHour: 9,
      },
    });

    for (let i = 1; i < plan.scheduleBlocks.length; i++) {
      expect(plan.scheduleBlocks[i].hourStart).toBeGreaterThanOrEqual(
        plan.scheduleBlocks[i - 1].hourStart
      );
    }
    expect(plan.memberDirectives[0].keyDirective).toContain('₹500/month budget');
  });
});
