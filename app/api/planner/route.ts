import { NextRequest, NextResponse } from 'next/server';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import {
  generateGroundedFamilyRoutinePlan,
  type RoutinePlannerInput,
} from '@/lib/planner/family-routine-planner';
import type { FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';

export const dynamic = 'force-dynamic';

const VALID_ROLES: FamilyMemberRole[] = [
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cityId = typeof body.cityId === 'string' ? body.cityId : 'delhi';
    const rawMembers: string[] = Array.isArray(body.members) ? body.members : ['adult', 'child'];
    const members = rawMembers.filter((m): m is FamilyMemberRole =>
      VALID_ROLES.includes(m as FamilyMemberRole)
    );

    const constraints: RoutinePlannerInput['constraints'] = {
      schoolRun: Boolean(body.constraints?.schoolRun ?? true),
      officeCommute: Boolean(body.constraints?.officeCommute ?? true),
      commuteMode: body.constraints?.commuteMode === 'transit-open' ? 'transit-open' : 'transit-ac',
      outdoorExerciseMinutes: Number(body.constraints?.outdoorExerciseMinutes ?? 45),
      hasHepaPurifier: Boolean(body.constraints?.hasHepaPurifier ?? true),
      availableMask: (['none', 'cloth-surgical', 'kn95-kf94', 'n95-fit'].includes(
        body.constraints?.availableMask
      )
        ? body.constraints.availableMask
        : 'kn95-kf94') as MaskGrade,
      naturalVentilationPreferred: Boolean(body.constraints?.naturalVentilationPreferred ?? false),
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
