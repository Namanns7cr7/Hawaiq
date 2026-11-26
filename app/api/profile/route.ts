import { NextRequest, NextResponse } from 'next/server';
import {
  getHouseholdProfile,
  isSupabaseConfigured,
  saveHouseholdProfile,
} from '@/lib/db/supabase-persistence';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get('householdKey') || 'default-household';
  const profile = await getHouseholdProfile(key);
  return NextResponse.json({
    supabaseConfigured: isSupabaseConfigured(),
    profile,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const saved = await saveHouseholdProfile({
      householdKey: typeof body.householdKey === 'string' ? body.householdKey : 'default-household',
      defaultCityId: typeof body.defaultCityId === 'string' ? body.defaultCityId : 'delhi',
      members: Array.isArray(body.members) ? body.members : ['adult', 'child'],
      constraints: typeof body.constraints === 'object' && body.constraints ? body.constraints : {},
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to save household profile', detail: err instanceof Error ? err.message : 'Unknown' },
      { status: 400 }
    );
  }
}
