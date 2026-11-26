import { NextRequest, NextResponse } from 'next/server';
import { getAllCitiesPollutionSnapshots, getCityPollutionSnapshot } from '@/lib/aqi/live-service';
import { TRANSBOUNDARY_CORRIDORS } from '@/lib/aqi/cities';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const cityId = searchParams.get('cityId') || 'delhi';
  const mode = searchParams.get('mode') || 'all';
  const refresh = searchParams.get('refresh') === 'true';

  if (mode === 'single') {
    const city = await getCityPollutionSnapshot(cityId, { forceRefresh: refresh });
    return NextResponse.json({ city, corridors: TRANSBOUNDARY_CORRIDORS });
  }

  const cities = await getAllCitiesPollutionSnapshots(cityId);
  const activeCity = cities.find((c) => c.id === cityId) ?? cities[0];

  return NextResponse.json({
    activeCity,
    cities,
    corridors: TRANSBOUNDARY_CORRIDORS,
    fetchedAt: new Date().toISOString(),
  });
}
