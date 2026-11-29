import { NextRequest, NextResponse } from 'next/server';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import {
  generateGroundedFamilyRoutinePlan,
  type RoutinePlannerInput,
} from '@/lib/planner/family-routine-planner';
import type { CommuteModeId, FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';

export const dynamic = 'force-dynamic';

const VALID_ROLES: FamilyMemberRole[] = [
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
];

const VALID_COMMUTE_MODES: CommuteModeId[] = [
  'transit-open',
  'private-car-open',
  'transit-ac',
  'metro-rail',
  'walk-cycle',
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cityId = typeof body.cityId === 'string' ? body.cityId : 'delhi';
    const rawMembers: string[] = Array.isArray(body.members) ? body.members : ['adult', 'child'];
    const members = rawMembers.filter((m): m is FamilyMemberRole =>
      VALID_ROLES.includes(m as FamilyMemberRole)
    );

    const rawCommute = body.constraints?.commuteMode;
    const commuteMode: CommuteModeId = VALID_COMMUTE_MODES.includes(rawCommute)
      ? rawCommute
      : 'transit-ac';

    const constraints: RoutinePlannerInput['constraints'] = {
      schoolRun: Boolean(body.constraints?.schoolRun ?? true),
      officeCommute: Boolean(body.constraints?.officeCommute ?? true),
      commuteMode,
      outdoorExerciseMinutes: Number(body.constraints?.outdoorExerciseMinutes ?? 45),
      hasHepaPurifier: Boolean(body.constraints?.hasHepaPurifier ?? true),
      availableMask: (['none', 'cloth-surgical', 'kn95-kf94', 'n95-fit'].includes(
        body.constraints?.availableMask
      )
        ? body.constraints.availableMask
        : 'kn95-kf94') as MaskGrade,
      naturalVentilationPreferred: Boolean(body.constraints?.naturalVentilationPreferred ?? false),
      monthlyBudgetInr: body.constraints?.monthlyBudgetInr,
      morningRunHour:
        typeof body.constraints?.morningRunHour === 'number'
          ? body.constraints.morningRunHour
          : undefined,
      commuteHour:
        typeof body.constraints?.commuteHour === 'number'
          ? body.constraints.commuteHour
          : undefined,
      childrenCount:
        typeof body.constraints?.childrenCount === 'number'
          ? body.constraints.childrenCount
          : undefined,
    };

    const city = await getCityPollutionSnapshot(cityId);
    const plan = await generateGroundedFamilyRoutinePlan(city, {
      cityId: city.id,
      members: members.length > 0 ? members : ['adult', 'child'],
      constraints,
    });

    return NextResponse.json({ plan, city });
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to generate routine plan', detail: err instanceof Error ? err.message : 'Unknown' },
      { status: 400 }
    );
  }
}
