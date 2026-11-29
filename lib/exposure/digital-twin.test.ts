import { describe, expect, it } from 'vitest';
import { buildCalibratedCitySnapshot, getCitySeedById } from '@/lib/aqi/cities';
import {
  calculateExposureDigitalTwin,
  type TwinScenarioInput,
} from './digital-twin';

describe('Exposure Digital Twin — Deterministic Respiratory Dosimetry', () => {
  const delhi = buildCalibratedCitySnapshot(getCitySeedById('delhi')!, {
    hourOverride: 9,
  });

  const scenario: TwinScenarioInput = {
    profile: 'adult',
    baseline: {
      outdoorExerciseHour: 7,
      outdoorExerciseDurationHours: 1,
      commuteHoursPerDay: 2,
      commuteMode: 'transit-open',
      commuteMask: 'none',
      homeVentilation: 'home-open-windows',
      homeHepaActive: false,
    },
    intervention: {
      outdoorExerciseHour: 15,
      outdoorExerciseDurationHours: 1,
      commuteHoursPerDay: 2,
      commuteMode: 'transit-ac',
      commuteMask: 'kn95-kf94',
      homeVentilation: 'home-closed-windows',
      homeHepaActive: true,
      hepaRoomEfficiency: 0.68,
    },
  };

  it('produces 100% reproducible results across repeated runs', () => {
    const run1 = calculateExposureDigitalTwin(delhi, scenario);
    const run2 = calculateExposureDigitalTwin(delhi, scenario);
    expect(run1).toEqual(run2);
    expect(run1.baselineTotalPm25Ug).toBeGreaterThan(run1.interventionTotalPm25Ug);
    expect(run1.avoidedPm25Ug).toBeCloseTo(
      run1.baselineTotalPm25Ug - run1.interventionTotalPm25Ug,
      1
    );
    expect(run1.reductionPct).toBeGreaterThan(40);
    expect(run1.hourly).toHaveLength(24);
  });

  it('yields zero reduction when baseline and intervention routines are identical', () => {
    const identical = calculateExposureDigitalTwin(delhi, {
      profile: 'child',
      baseline: scenario.baseline,
      intervention: { ...scenario.baseline, hepaRoomEfficiency: 0.65 },
    });
    expect(identical.baselineTotalPm25Ug).toBe(identical.interventionTotalPm25Ug);
    expect(identical.avoidedPm25Ug).toBe(0);
    expect(identical.reductionPct).toBe(0);
  });

  it('scales inhaled dose according to age- and role-specific minute ventilation rates', () => {
    const toddlerTwin = calculateExposureDigitalTwin(delhi, {
      ...scenario,
      profile: 'toddler',
    });
    const adultTwin = calculateExposureDigitalTwin(delhi, {
      ...scenario,
      profile: 'adult',
    });
    const pregnantTwin = calculateExposureDigitalTwin(delhi, {
      ...scenario,
      profile: 'pregnant',
    });
    expect(adultTwin.baselineTotalPm25Ug).toBeGreaterThan(toddlerTwin.baselineTotalPm25Ug);
    expect(pregnantTwin.baselineTotalPm25Ug).toBeGreaterThan(toddlerTwin.baselineTotalPm25Ug);
  });

  it('tracks transport CO2 separately from personal PM2.5 exposure and lowers dose for indoor exercise', () => {
    const outdoorEx = calculateExposureDigitalTwin(delhi, {
      ...scenario,
      intervention: {
        ...scenario.intervention,
        exerciseMode: 'outdoor',
        commuteMode: 'walk-cycle',
      },
    });
    const indoorEx = calculateExposureDigitalTwin(delhi, {
      ...scenario,
      intervention: {
        ...scenario.intervention,
        exerciseMode: 'indoor',
        commuteMode: 'metro-rail',
      },
    });

    expect(outdoorEx.interventionCo2GramsPerDay).toBe(0);
    expect(indoorEx.interventionCo2GramsPerDay).toBeGreaterThan(0);
    expect(indoorEx.interventionTotalPm25Ug).toBeLessThan(outdoorEx.interventionTotalPm25Ug);
  });
});
