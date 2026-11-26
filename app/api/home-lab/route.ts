import { NextRequest, NextResponse } from 'next/server';
import {
  calculateHomeAirLab,
  type BudgetTier,
  type CookingSource,
  type EnvelopeSealing,
} from '@/lib/home-lab/indoor-air-lab';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = calculateHomeAirLab({
      outdoorPm25: Number(body.outdoorPm25 ?? 110),
      roomAreaM2: Number(body.roomAreaM2 ?? 20),
      ceilingHeightM: Number(body.ceilingHeightM ?? 2.8),
      sealing: (body.sealing ?? 'standard') as EnvelopeSealing,
      cookingSource: (body.cookingSource ?? 'electric-induction') as CookingSource,
      budgetTier: (body.budgetTier ?? 'mid-hepa') as BudgetTier,
      targetAch: Number(body.targetAch ?? 5),
    });

    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      { error: 'Failed to calculate Home Air Lab scenario', detail: err instanceof Error ? err.message : 'Unknown' },
      { status: 400 }
    );
  }
}
