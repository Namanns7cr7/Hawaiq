'use client';

import { Clock } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { RoutineTimeBlock } from '@/lib/planner/family-routine-planner';

export interface ScheduleTimelineCardProps {
  cityName: string;
  scheduleBlocks: RoutineTimeBlock[];
}

export function ScheduleTimelineCard({
  cityName,
  scheduleBlocks,
}: ScheduleTimelineCardProps) {
  return (
    <GlassCard className="p-5 sm:p-6">
      <h3 className="font-display text-lg font-bold text-text">Today’s activity timeline</h3>
      <p className="text-xs text-muted">
        Ordered chronologically using {cityName}’s hourly PM2.5 forecast.
      </p>

      <div className="mt-4 space-y-3" data-testid="schedule-blocks-list">
        {scheduleBlocks.map((blk) => (
          <div key={blk.id} className="rounded-xl border border-border bg-surface2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                <Clock className="h-3 w-3 text-lime" aria-hidden="true" />
                {blk.timeWindow}
              </span>
              <span
                className="rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
                style={{
                  backgroundColor: `${blk.forecastBandColor}22`,
                  color: blk.forecastBandColor,
                }}
              >
                AQI {blk.forecastAqi} · PM2.5 {blk.forecastPm25} µg/m³
              </span>
              <span className="rounded-md border border-border px-2 py-0.5 text-[11px] font-medium text-muted">
                {blk.locationAction}
              </span>
            </div>
            <h4 className="mt-2 font-display text-base font-bold text-text">{blk.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-muted">{blk.rationale}</p>
            <div className="mt-2 font-mono text-[11px] text-muted">
              For: <strong className="text-text">{blk.targetMemberLabels.join(', ')}</strong> · Mask:{' '}
              <strong className="text-text">{blk.maskRecommendation}</strong>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  );
}
