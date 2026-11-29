import { NextRequest, NextResponse } from 'next/server';
import { runHawaIQAssistant } from '@/lib/ai/hawaiq-assistant';
import type { FamilyMemberRole } from '@/lib/exposure/digital-twin';

export const dynamic = 'force-dynamic';

// Simple per-instance rate limiter (sliding 60-second window)
const RATE_WINDOW_MS = 60_000;
let windowStart = Date.now();
let requestCount = 0;

export async function POST(req: NextRequest) {
  const now = Date.now();
  if (now - windowStart > RATE_WINDOW_MS) {
    windowStart = now;
    requestCount = 0;
  }
  const limit = Number(process.env.AI_RATE_LIMIT_PER_MINUTE ?? 30);
  if (requestCount >= limit) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please wait a moment before sending another query.' },
      { status: 429 }
    );
  }
  requestCount += 1;

  try {
    const body = await req.json();
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const cityId = typeof body.cityId === 'string' ? body.cityId : 'delhi';
    const profile = (body.profile ?? undefined) as FamilyMemberRole | undefined;
    const budgetInr = typeof body.budgetInr === 'string' ? body.budgetInr : undefined;

    const response = await runHawaIQAssistant({
      message,
      cityId,
      profile,
      budgetInr,
    });

    return NextResponse.json(response);
  } catch (err) {
    return NextResponse.json(
      { error: 'Assistant processing failed', detail: err instanceof Error ? err.message : 'Unknown' },
      { status: 500 }
    );
  }
}
