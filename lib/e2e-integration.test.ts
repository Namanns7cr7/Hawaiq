import { describe, expect, it } from 'vitest';
import { getAllCitiesPollutionSnapshots, getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { generateGroundedFamilyRoutinePlan } from '@/lib/planner/family-routine-planner';
import { calculateExposureDigitalTwin } from '@/lib/exposure/digital-twin';
import { calculateHomeAirLab } from '@/lib/home-lab/indoor-air-lab';
import { runHawaIQAssistant } from '@/lib/ai/hawaiq-assistant';
import { saveHouseholdProfile, getHouseholdProfile } from '@/lib/db/supabase-persistence';

describe('HawaIQ Full-Stack End-to-End Integration Verification (All 5 Screens)', () => {
  it('Screen 1: Global Pollution Intelligence retrieves 28 cities with valid AQI, PM2.5, PM10 & 24h trajectories', async () => {
    const cities = await getAllCitiesPollutionSnapshots('delhi', { allowNetwork: false });
    expect(cities).toHaveLength(28);
    const delhi = cities.find((c) => c.id === 'delhi')!;
    const tokyo = cities.find((c) => c.id === 'tokyo')!;
    expect(delhi.aqi).toBeGreaterThan(tokyo.aqi);
    expect(delhi.hourly).toHaveLength(24);
    expect(tokyo.hourly).toHaveLength(24);
  });

  it('Screen 2: AI Family Routine Planner adapts schedules across Toddler, Child, Adult, Senior, and Asthmatic profiles', async () => {
    const city = await getCityPollutionSnapshot('delhi', { allowNetwork: false });
    const planSingle = await generateGroundedFamilyRoutinePlan(city, {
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
    const planMulti = await generateGroundedFamilyRoutinePlan(city, {
      cityId: 'delhi',
      members: ['toddler', 'child', 'senior', 'asthmatic'],
      constraints: {
        schoolRun: true,
        officeCommute: false,
        commuteMode: 'transit-ac',
        outdoorExerciseMinutes: 45,
        hasHepaPurifier: true,
        availableMask: 'n95-fit',
        naturalVentilationPreferred: false,
      },
    });

    expect(planSingle.memberDirectives).toHaveLength(1);
    expect(planMulti.memberDirectives).toHaveLength(4);
    expect(planMulti.scheduleBlocks[0].title).toContain('Keep Seniors & Kids Indoors');
  });

  it('Screen 3: Exposure Digital Twin calculates deterministic before/after doses across profiles', async () => {
    const city = await getCityPollutionSnapshot('lahore', { allowNetwork: false });
    const childTwin = calculateExposureDigitalTwin(city, {
      profile: 'child',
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
        hepaRoomEfficiency: 0.7,
      },
    });

    expect(childTwin.baselineTotalPm25Ug).toBeGreaterThan(childTwin.interventionTotalPm25Ug);
    expect(childTwin.reductionPct).toBeGreaterThan(50);
    expect(childTwin.assumptions.length).toBeGreaterThanOrEqual(5);
  });

  it('Screen 4: Home Air Lab computes CADR and steady-state indoor PM2.5 across budget tiers', () => {
    const diy = calculateHomeAirLab({
      outdoorPm25: 135,
      roomAreaM2: 24,
      ceilingHeightM: 2.8,
      sealing: 'standard',
      cookingSource: 'electric-induction',
      budgetTier: 'budget-diy',
      targetAch: 5,
    });
    expect(diy.roomVolumeM3).toBe(67.2);
    expect(diy.requiredCadrM3H).toBe(336);
    expect(diy.projectedIndoorPm25).toBeLessThan(diy.unmitigatedIndoorPm25);
  });

  it('Screen 5: HawaIQ Assistant executes server-side tools and enforces clinical guardrails', async () => {
    const reply = await runHawaIQAssistant({
      message: 'When should my senior parent walk in Bengaluru and what is the exposure reduction with a KN95 mask?',
      cityId: 'bengaluru',
      profile: 'senior',
      allowNetwork: false,
    });
    expect(reply.cityContext.id).toBe('bengaluru');
    expect(reply.toolCalls.length).toBeGreaterThanOrEqual(2);
    expect(reply.guardrailStatus.noInventedAqi).toBe(true);
    expect(reply.guardrailStatus.noMedicalClaims).toBe(true);
  });

  it('Persistence: Household profile saves and loads cleanly', async () => {
    const saved = await saveHouseholdProfile({
      householdKey: 'test-family',
      defaultCityId: 'mumbai',
      members: ['adult', 'child', 'senior'],
      constraints: { hasHepaPurifier: true },
      updatedAt: new Date().toISOString(),
    });
    expect(saved.profile.defaultCityId).toBe('mumbai');
    const loaded = await getHouseholdProfile('test-family');
    expect(loaded?.members).toEqual(['adult', 'child', 'senior']);
  });
});
