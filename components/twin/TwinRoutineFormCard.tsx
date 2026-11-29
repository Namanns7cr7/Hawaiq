'use client';

import { CheckCircle2, Sliders } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { MASK_EFFICIENCY, type TwinRoutineConfig } from '@/lib/exposure/digital-twin';
import { isCommuteModeId, isExerciseMode, isHomeVentilation, isMaskGrade } from '@/lib/validation/schemas';

export interface TwinRoutineFormCardProps {
  variant: 'baseline' | 'intervention';
  config: TwinRoutineConfig;
  onChange: (patch: Partial<TwinRoutineConfig>) => void;
}

export function TwinRoutineFormCard({
  variant,
  config,
  onChange,
}: TwinRoutineFormCardProps) {
  const isBaseline = variant === 'baseline';
  const prefix = isBaseline ? 'base' : 'int';
  const accentText = isBaseline ? 'text-rose' : 'text-lime';
  const rangeAccent = isBaseline ? 'accent-rose-400' : 'accent-teal-400';
  const hepaEffPct = Math.round((config.hepaRoomEfficiency ?? 0.68) * 100);

  return (
    <GlassCard className="p-5">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <span className={`font-mono text-xs font-bold uppercase ${accentText}`}>
          {isBaseline ? 'Current / Baseline' : 'Adjusted Routine'}
        </span>
        {isBaseline ? (
          <Sliders className="h-4 w-4 text-rose" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-4 w-4 text-lime" aria-hidden="true" />
        )}
      </div>

      <div className="mt-4 space-y-3.5 text-xs">
        <div>
          <label htmlFor={`${prefix}-exercise-mode`} className="mb-1 block font-medium text-muted">
            Exercise Setting
          </label>
          <select
            id={`${prefix}-exercise-mode`}
            data-testid={`${prefix}-exercise-mode`}
            value={config.exerciseMode ?? 'outdoor'}
            onChange={(e) => {
              const mode = e.target.value;
              if (isExerciseMode(mode)) onChange({ exerciseMode: mode });
            }}
            className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
          >
            <option value="outdoor">Outdoor Exercise (Park / Street)</option>
            <option value="indoor">Indoor Exercise (Home / Gym)</option>
          </select>
        </div>

        <div>
          <div className="mb-1 flex justify-between font-medium text-muted">
            <label htmlFor={`${prefix}-ex-hour`}>Exercise Start Hour</label>
            <span className={`font-mono ${accentText}`}>
              {String(config.outdoorExerciseHour).padStart(2, '0')}:00
            </span>
          </div>
          <input
            id={`${prefix}-ex-hour`}
            data-testid={`${prefix}-ex-hour-slider`}
            type="range"
            min={0}
            max={23}
            value={config.outdoorExerciseHour}
            onChange={(e) => onChange({ outdoorExerciseHour: Number(e.target.value) })}
            className={`w-full ${rangeAccent}`}
          />
        </div>

        <div>
          <div className="mb-1 flex justify-between font-medium text-muted">
            <label htmlFor={`${prefix}-ex-dur`}>Exercise Duration</label>
            <span className={`font-mono ${accentText}`}>
              {config.outdoorExerciseDurationHours} h
            </span>
          </div>
          <input
            id={`${prefix}-ex-dur`}
            type="range"
            min={0}
            max={3}
            value={config.outdoorExerciseDurationHours}
            onChange={(e) => onChange({ outdoorExerciseDurationHours: Number(e.target.value) })}
            className={`w-full ${rangeAccent}`}
          />
        </div>

        <div>
          <label htmlFor={`${prefix}-commute-mode`} className="mb-1 block font-medium text-muted">
            Commute Mode ({config.commuteHoursPerDay}h/day)
          </label>
          <select
            id={`${prefix}-commute-mode`}
            data-testid={`${prefix}-commute-mode`}
            value={config.commuteMode}
            onChange={(e) => {
              const mode = e.target.value;
              if (isCommuteModeId(mode)) onChange({ commuteMode: mode });
            }}
            className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
          >
            <option value="private-car-open">
              Private Car — Windows Open (1.05× PM2.5 · 170 g CO₂/km)
            </option>
            <option value="transit-open">Open Bus / Auto (1.10× PM2.5 · 68 g CO₂/km)</option>
            <option value="transit-ac">
              Private Car — AC Recirculate (0.42× PM2.5 · 185 g CO₂/km)
            </option>
            <option value="metro-rail">Enclosed Metro / Rail (0.38× PM2.5 · 28 g CO₂/km)</option>
            <option value="walk-cycle">
              Cycling / Walking on Road (1.00× PM2.5 · 0 g CO₂/km)
            </option>
          </select>
        </div>

        <div>
          <label htmlFor={`${prefix}-mask`} className="mb-1 block font-medium text-muted">
            Commute Mask
          </label>
          <select
            id={`${prefix}-mask`}
            data-testid={isBaseline ? undefined : 'int-mask-select'}
            value={config.commuteMask}
            onChange={(e) => {
              const mask = e.target.value;
              if (isMaskGrade(mask)) onChange({ commuteMask: mask });
            }}
            className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
          >
            {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${prefix}-vent`} className="mb-1 block font-medium text-muted">
            Home Windows
          </label>
          <select
            id={`${prefix}-vent`}
            value={config.homeVentilation}
            onChange={(e) => {
              const ventilation = e.target.value;
              if (isHomeVentilation(ventilation)) onChange({ homeVentilation: ventilation });
            }}
            className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
          >
            <option value="home-closed-windows">
              {isBaseline ? 'Windows Closed (0.52×)' : 'Windows Closed During Peaks (0.52×)'}
            </option>
            <option value="home-open-windows">Windows Open (0.82×)</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-2.5">
          <span className="font-medium text-text">
            {isBaseline ? 'Indoor HEPA Purifier' : `Indoor HEPA Purifier (${hepaEffPct}%)`}
          </span>
          <input
            type="checkbox"
            data-testid={isBaseline ? undefined : 'int-hepa-checkbox'}
            checked={config.homeHepaActive}
            onChange={(e) => onChange({ homeHepaActive: e.target.checked })}
            className={`h-4 w-4 ${rangeAccent}`}
          />
        </label>
      </div>
    </GlassCard>
  );
}
