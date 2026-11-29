'use client';

import Link from 'next/link';
import { ArrowRight, Bot, CalendarClock } from 'lucide-react';
import type { AqiBandMeta, CityPollutionSnapshot } from '@/lib/aqi/types';

export interface MorningBriefingCardProps {
  selectedCity: CityPollutionSnapshot;
  displayAqi: number;
  displayPm25: number;
  whoMultiple: number;
  band: AqiBandMeta;
  safestWindowLabel: string;
  safestWindowPm25: number;
  verdictHeadline: string;
  verdictAction: string;
  apiError: string | null;
  lastUpdated: string | null;
}

export function MorningBriefingCard({
  selectedCity,
  displayAqi,
  displayPm25,
  whoMultiple,
  band,
  safestWindowLabel,
  safestWindowPm25,
  verdictHeadline,
  verdictAction,
  apiError,
  lastUpdated,
}: MorningBriefingCardProps) {
  return (
    <section
      aria-label="Today's Air Quality Summary"
      className="mb-6 rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
            <span className="font-mono uppercase tracking-wider text-text">
              {selectedCity.name}, {selectedCity.country}
            </span>
            <span aria-hidden="true">·</span>
            <span data-testid="briefing-freshness">
              {apiError
                ? 'Offline fallback (calibrated baseline)'
                : selectedCity.source.isLive
                  ? `Live data (${lastUpdated ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'})`
                  : 'Calibrated diurnal baseline'}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
              {selectedCity.name}, {selectedCity.country}
            </h1>
            <span
              data-testid="active-city-aqi-badge"
              className="rounded-lg px-2.5 py-1 font-mono text-xs font-bold"
              style={{
                backgroundColor: band.bgSoft,
                color: band.color,
                border: `1px solid ${band.borderColor}`,
              }}
            >
              AQI {displayAqi} · {band.shortLabel}
            </span>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-text/90">
            {verdictHeadline}{' '}
            <span className="text-muted">
              PM2.5 is {displayPm25} µg/m³ ({whoMultiple}× WHO 24-hour guideline).
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface2 p-4 lg:w-[460px]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-text">Most important step right now</span>
            <span className="font-mono text-[11px] text-lime">
              Cleanest window: {safestWindowLabel} ({safestWindowPm25} µg/m³)
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted">{verdictAction}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href="/planner"
              className="inline-flex items-center gap-1.5 rounded-lg bg-lime px-3.5 py-2 text-xs font-bold text-[#07150f] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Build today’s plan</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/assistant"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <Bot className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
              <span>Ask a question</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
