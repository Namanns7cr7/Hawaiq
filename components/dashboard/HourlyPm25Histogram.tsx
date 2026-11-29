'use client';

import { useMemo } from 'react';
import { getAqiBand } from '@/lib/aqi/epa';
import type { HourlyAqiPoint } from '@/lib/aqi/types';

export interface HourlyPm25HistogramProps {
  cityName: string;
  hourly: HourlyAqiPoint[];
  hourOffset: number | null;
  onSelectHour: (hour: number) => void;
  safestWindowLabel: string;
  worstHourLabel: string;
  worstHourPm25: number;
  mixingHeightMeters: number;
}

export function HourlyPm25Histogram({
  cityName,
  hourly,
  hourOffset,
  onSelectHour,
  safestWindowLabel,
  worstHourLabel,
  worstHourPm25,
  mixingHeightMeters,
}: HourlyPm25HistogramProps) {
  const maxPm25 = useMemo(() => Math.max(...hourly.map((h) => h.pm25), 40), [hourly]);

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-text">
            Today’s hourly PM2.5 curve — {cityName}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Click any bar to preview that hour on the globe. Best window:{' '}
            <strong className="text-text">{safestWindowLabel}</strong> · Highest hour:{' '}
            <strong className="text-text">
              {worstHourLabel} ({worstHourPm25} µg/m³)
            </strong>
          </p>
        </div>
        <span className="rounded-md border border-border bg-surface2 px-2.5 py-1 font-mono text-[11px] text-muted">
          Mixing height: {mixingHeightMeters}m
        </span>
      </div>

      <div
        className="mt-4 grid h-28 grid-cols-24 items-end gap-1 pt-2"
        role="list"
        aria-label="24-hour PM2.5 profile"
      >
        {hourly.map((pt) => {
          const heightPct = Math.max(10, Math.round((pt.pm25 / maxPm25) * 100));
          const ptBand = getAqiBand(pt.aqi);
          const isSelected = hourOffset === pt.hour;
          return (
            <div key={pt.hour} role="listitem" className="h-full">
              <button
                type="button"
                aria-pressed={isSelected}
                aria-label={`${pt.label}: PM2.5 ${pt.pm25} µg/m³, AQI ${pt.aqi}`}
                onClick={() => onSelectHour(pt.hour)}
                className={`group relative flex h-full w-full flex-col justify-end rounded-t transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
                  isSelected ? 'ring-1 ring-white' : ''
                }`}
              >
                <div
                  className="w-full rounded-t transition-all"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: ptBand.color,
                    opacity: isSelected ? 1 : 0.72,
                  }}
                />
                <span className="mt-1 text-center font-mono text-[9px] text-muted">
                  {pt.hour % 3 === 0 ? String(pt.hour).padStart(2, '0') : ''}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
