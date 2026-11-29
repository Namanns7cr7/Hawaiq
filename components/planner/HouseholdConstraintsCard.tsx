'use client';

import { Users } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { CityPollutionSnapshot } from '@/lib/aqi/types';
import { FAMILY_PROFILES, MASK_EFFICIENCY, type FamilyMemberRole } from '@/lib/exposure/digital-twin';
import type { HouseholdConfig } from '@/lib/hawaiq-context';
import { isBudgetBandInr, isCommuteModeId, isMaskGrade } from '@/lib/validation/schemas';

const ALL_ROLES: FamilyMemberRole[] = [
  'toddler',
  'child',
  'adult',
  'senior',
  'asthmatic',
  'pregnant',
];

export interface HouseholdConstraintsCardProps {
  cities: CityPollutionSnapshot[];
  selectedCityId: string;
  household: HouseholdConfig;
  onSelectCity: (cityId: string) => void;
  onToggleMember: (role: FamilyMemberRole) => void;
  onUpdateHousehold: (patch: Partial<HouseholdConfig>) => void;
  onInvalidateAiOverride: () => void;
}

export function HouseholdConstraintsCard({
  cities,
  selectedCityId,
  household,
  onSelectCity,
  onToggleMember,
  onUpdateHousehold,
  onInvalidateAiOverride,
}: HouseholdConstraintsCardProps) {
  return (
    <div className="flex flex-col gap-5 lg:col-span-4">
      <GlassCard className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-text">
            <Users className="h-4 w-4 text-lime" aria-hidden="true" />
            <span>Who are we planning for?</span>
          </h2>
          <span className="font-mono text-xs text-muted">
            {household.members.length} selected
          </span>
        </div>

        <div
          className="mt-3.5 grid grid-cols-1 gap-2"
          role="group"
          aria-label="Family member profiles"
        >
          {ALL_ROLES.map((role) => {
            const meta = FAMILY_PROFILES[role];
            const active = household.members.includes(role);
            return (
              <button
                key={role}
                type="button"
                data-testid={`profile-toggle-${role}`}
                aria-pressed={active}
                onClick={() => {
                  onInvalidateAiOverride();
                  onToggleMember(role);
                }}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                  active
                    ? 'border-white/25 bg-white/10 text-text'
                    : 'border-border bg-surface2 text-muted hover:border-white/15 hover:text-text'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-text">
                    {meta.label}{' '}
                    <span className="font-mono text-[10.5px] text-muted">({meta.ageRange})</span>
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-muted">
                    {meta.description}
                  </div>
                </div>
                <span
                  className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    active ? 'bg-lime text-[#07150f]' : 'bg-white/10 text-muted'
                  }`}
                >
                  {active ? 'Active' : 'Add'}
                </span>
              </button>
            );
          })}
        </div>
      </GlassCard>

      <GlassCard className="p-5">
        <h2 className="font-display text-base font-bold text-text">
          Routine &amp; budget constraints
        </h2>
        <div className="mt-4 space-y-3.5 text-xs">
          <div>
            <label htmlFor="planner-city" className="mb-1 block font-medium text-muted">
              City
            </label>
            <select
              id="planner-city"
              value={selectedCityId}
              onChange={(e) => {
                onInvalidateAiOverride();
                onSelectCity(e.target.value);
              }}
              className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.country} — AQI {c.aqi} (PM2.5 {c.pm25} µg/m³)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="planner-budget" className="mb-1 block font-medium text-muted">
              Monthly air-protection budget
            </label>
            <select
              id="planner-budget"
              data-testid="planner-budget-select"
              value={household.monthlyBudgetInr}
              onChange={(e) => {
                const b = e.target.value;
                if (!isBudgetBandInr(b)) return;
                onInvalidateAiOverride();
                onUpdateHousehold({
                  monthlyBudgetInr: b,
                  hasHepaPurifier: b === '15000',
                });
              }}
              className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
            >
              <option value="0">₹0 / Free habits only (timing + sealing)</option>
              <option value="500">₹500 / Student budget (reusable N95 mask + timing)</option>
              <option value="3500">₹3,500 / DIY box-fan filter + masks</option>
              <option value="15000">₹15,000+ / Room HEPA purifier + masks</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="planner-run-hour" className="mb-1 block font-medium text-muted">
                Usual run / walk hour
              </label>
              <select
                id="planner-run-hour"
                value={household.morningRunHour}
                onChange={(e) => {
                  onInvalidateAiOverride();
                  onUpdateHousehold({ morningRunHour: Number(e.target.value) });
                }}
                className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
              >
                {[5, 6, 7, 8, 9, 15, 17, 18, 19].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="planner-commute-hour" className="mb-1 block font-medium text-muted">
                Morning commute hour
              </label>
              <select
                id="planner-commute-hour"
                value={household.commuteHour}
                onChange={(e) => {
                  onInvalidateAiOverride();
                  onUpdateHousehold({ commuteHour: Number(e.target.value) });
                }}
                className="w-full rounded-xl border border-border bg-[#0b131b] px-2.5 py-2 text-xs font-semibold text-slate-100"
              >
                {[7, 8, 9, 10, 11].map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface2 p-2.5">
              <input
                type="checkbox"
                checked={household.schoolRun}
                onChange={(e) => {
                  onInvalidateAiOverride();
                  onUpdateHousehold({ schoolRun: e.target.checked });
                }}
                className="accent-teal-400"
              />
              <span className="font-medium text-text">School drop-off</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface2 p-2.5">
              <input
                type="checkbox"
                checked={household.officeCommute}
                onChange={(e) => {
                  onInvalidateAiOverride();
                  onUpdateHousehold({ officeCommute: e.target.checked });
                }}
                className="accent-teal-400"
              />
              <span className="font-medium text-text">Work / College</span>
            </label>
          </div>

          <div>
            <label htmlFor="planner-commute-mode" className="mb-1 block font-medium text-muted">
              Commute mode
            </label>
            <select
              id="planner-commute-mode"
              value={household.commuteMode}
              onChange={(e) => {
                const mode = e.target.value;
                if (!isCommuteModeId(mode)) return;
                onInvalidateAiOverride();
                onUpdateHousehold({ commuteMode: mode });
              }}
              className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
            >
              <option value="metro-rail">Enclosed Metro / Rail</option>
              <option value="transit-ac">Car AC Recirculate</option>
              <option value="transit-open">Open Bus / Auto / Two-Wheeler</option>
            </select>
          </div>

          <div>
            <label htmlFor="planner-mask" className="mb-1 block font-medium text-muted">
              Mask available
            </label>
            <select
              id="planner-mask"
              value={household.availableMask}
              onChange={(e) => {
                const mask = e.target.value;
                if (!isMaskGrade(mask)) return;
                onInvalidateAiOverride();
                onUpdateHousehold({ availableMask: mask });
              }}
              className="w-full rounded-xl border border-border bg-[#0b131b] px-3 py-2 text-xs font-semibold text-slate-100"
            >
              {Object.entries(MASK_EFFICIENCY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface2 p-3">
            <span className="font-medium text-text">HEPA purifier at home</span>
            <input
              type="checkbox"
              checked={household.hasHepaPurifier}
              onChange={(e) => {
                onInvalidateAiOverride();
                onUpdateHousehold({ hasHepaPurifier: e.target.checked });
              }}
              className="h-4 w-4 accent-teal-400"
            />
          </label>
        </div>
      </GlassCard>
    </div>
  );
}
