import { NextRequest, NextResponse } from 'next/server';
import { getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import {
  calculateExposureDigitalTwin,
  type CommuteModeId,
  type FamilyMemberRole,
  type MaskGrade,
  type TwinScenarioInput,
} from '@/lib/exposure/digital-twin';

export const dynamic = 'force-dynamic';

const VALID_COMMUTE: CommuteModeId[] = [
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
    const profile: FamilyMemberRole = body.profile ?? 'adult';

    const bCommute = VALID_COMMUTE.includes(body.baseline?.commuteMode)
      ? body.baseline.commuteMode
      : 'transit-open';
    const iCommute = VALID_COMMUTE.includes(body.intervention?.commuteMode)
      ? body.intervention.commuteMode
      : 'metro-rail';

    const input: TwinScenarioInput = {
      profile,
      baseline: {
        outdoorExerciseHour: Number(body.baseline?.outdoorExerciseHour ?? 7),
        outdoorExerciseDurationHours: Number(body.baseline?.outdoorExerciseDurationHours ?? 1),
        exerciseMode: body.baseline?.exerciseMode === 'indoor' ? 'indoor' : 'outdoor',
        commuteHoursPerDay: Number(body.baseline?.commuteHoursPerDay ?? 2),
        commuteMode: bCommute,
        commuteMask: (body.baseline?.commuteMask ?? 'none') as MaskGrade,
        homeVentilation:
          body.baseline?.homeVentilation === 'home-closed-windows'
            ? 'home-closed-windows'
            : 'home-open-windows',
        homeHepaActive: Boolean(body.baseline?.homeHepaActive ?? false),
      },
      intervention: {
        outdoorExerciseHour: Number(body.intervention?.outdoorExerciseHour ?? 15),
        outdoorExerciseDurationHours: Number(body.intervention?.outdoorExerciseDurationHours ?? 1),
        exerciseMode: body.intervention?.exerciseMode === 'indoor' ? 'indoor' : 'outdoor',
        commuteHoursPerDay: Number(body.intervention?.commuteHoursPerDay ?? 2),
        commuteMode: iCommute,
        commuteMask: (body.intervention?.commuteMask ?? 'kn95-kf94') as MaskGrade,
        homeVentilation:
          body.intervention?.homeVentilation === 'home-open-windows'
            ? 'home-open-windows'
            : 'home-closed-windows',
        homeHepaActive: Boolean(body.intervention?.homeHepaActive ?? true),
        hepaRoomEfficiency: Number(body.intervention?.hepaRoomEfficiency ?? 0.68),
      },
    };

    const city = await getCityPollutionSnapshot(cityId);
    const comparison = calculateExposureDigitalTwin(city, input);

    return NextResponse.json({ comparison, city });
  } catch (err) {
    return NextResponse.json(
      { error: 'Invalid exposure simulation request', detail: err instanceof Error ? err.message : 'Unknown' },
      { status: 400 }
    );
  }
}
