'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  GLOBAL_CITY_SEEDS,
  TRANSBOUNDARY_CORRIDORS,
  buildCalibratedCitySnapshot,
} from '@/lib/aqi/cities';
import type { CityPollutionSnapshot, TransboundaryCorridor } from '@/lib/aqi/types';
import type { CommuteModeId, FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';

export type BudgetBandInr = '0' | '500' | '3500' | '15000';

export interface HouseholdConfig {
  presetName?: string;
  members: FamilyMemberRole[];
  /** Number of children represented in the household (supports "two children" etc.) */
  childrenCount: number;
  schoolRun: boolean;
  officeCommute: boolean;
  commuteMode: CommuteModeId;
  outdoorExerciseMinutes: number;
  morningRunHour: number;
  commuteHour: number;
  hasHepaPurifier: boolean;
  availableMask: MaskGrade;
  naturalVentilationPreferred: boolean;
  monthlyBudgetInr: BudgetBandInr;
}

interface HawaIQContextValue {
  cities: CityPollutionSnapshot[];
  corridors: TransboundaryCorridor[];
  selectedCityId: string;
  selectedCity: CityPollutionSnapshot;
  selectCity: (cityId: string) => void;
  refreshLiveCity: (cityId?: string) => Promise<void>;
  isRefreshing: boolean;
  apiError: string | null;
  lastUpdated: string | null;
  household: HouseholdConfig;
  updateHousehold: (patch: Partial<HouseholdConfig>) => void;
  toggleFamilyMember: (role: FamilyMemberRole) => void;
}

const INITIAL_CITIES: CityPollutionSnapshot[] = GLOBAL_CITY_SEEDS.map((seed) =>
  buildCalibratedCitySnapshot(seed, { now: new Date('2026-11-26T09:00:00Z') })
);

const DEFAULT_HOUSEHOLD: HouseholdConfig = {
  presetName: 'Family household',
  members: ['adult', 'child', 'senior'],
  childrenCount: 1,
  schoolRun: true,
  officeCommute: true,
  commuteMode: 'transit-ac',
  outdoorExerciseMinutes: 45,
  morningRunHour: 7,
  commuteHour: 9,
  hasHepaPurifier: true,
  availableMask: 'kn95-kf94',
  naturalVentilationPreferred: false,
  monthlyBudgetInr: '15000',
};

const HawaIQCtx = createContext<HawaIQContextValue | null>(null);

function readPersisted(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePersisted(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function HawaIQProvider({ children }: { children: ReactNode }) {
  const [cities, setCities] = useState<CityPollutionSnapshot[]>(INITIAL_CITIES);
  const [selectedCityId, setSelectedCityId] = useState<string>('delhi');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [household, setHousehold] = useState<HouseholdConfig>(DEFAULT_HOUSEHOLD);
  const [hydrated, setHydrated] = useState<boolean>(false);

  // Hydrate stored household preferences across reloads and navigation
  useEffect(() => {
    const savedCity = readPersisted('hawaiq-city');
    if (savedCity && GLOBAL_CITY_SEEDS.some((s) => s.id === savedCity)) {
      setSelectedCityId(savedCity);
    }
    const savedHousehold = readPersisted('hawaiq-household');
    if (savedHousehold) {
      try {
        const parsed = JSON.parse(savedHousehold);
        if (parsed && Array.isArray(parsed.members) && parsed.members.length > 0) {
          setHousehold((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // Ignore malformed cache
      }
    }
    setHydrated(true);
  }, []);

  const refreshLiveCity = useCallback(
    async (targetId?: string) => {
      const id = targetId ?? selectedCityId;
      setIsRefreshing(true);
      try {
        const res = await fetch(`/api/aqi?cityId=${encodeURIComponent(id)}`);
        if (!res.ok) {
          setApiError(
            `Live air quality service returned HTTP ${res.status}. Showing calibrated regional baseline instead of live sensor readings.`
          );
          return;
        }
        const data = await res.json();
        if (Array.isArray(data.cities) && data.cities.length > 0) {
          setCities(data.cities);
        } else if (data.activeCity) {
          setCities((prev) =>
            prev.map((c) => (c.id === data.activeCity.id ? data.activeCity : c))
          );
        }
        setApiError(null);
        setLastUpdated(data.fetchedAt ?? new Date().toISOString());
      } catch {
        setApiError(
          'Unable to reach the live air quality API right now. Showing calibrated regional baseline rather than live measurements.'
        );
      } finally {
        setIsRefreshing(false);
      }
    },
    [selectedCityId]
  );

  useEffect(() => {
    if (!hydrated) return;
    void refreshLiveCity(selectedCityId);
  }, [hydrated, selectedCityId, refreshLiveCity]);

  const selectCity = useCallback((cityId: string) => {
    setSelectedCityId(cityId);
    writePersisted('hawaiq-city', cityId);
  }, []);

  const updateHousehold = useCallback((patch: Partial<HouseholdConfig>) => {
    setHousehold((prev) => {
      const next = { ...prev, ...patch };
      writePersisted('hawaiq-household', JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleFamilyMember = useCallback((role: FamilyMemberRole) => {
    setHousehold((prev) => {
      const exists = prev.members.includes(role);
      const nextMembers = exists
        ? prev.members.length > 1
          ? prev.members.filter((m) => m !== role)
          : prev.members
        : [...prev.members, role];
      const next = { ...prev, members: nextMembers };
      writePersisted('hawaiq-household', JSON.stringify(next));
      return next;
    });
  }, []);

  const selectedCity = useMemo(
    () => cities.find((c) => c.id === selectedCityId) ?? cities[0],
    [cities, selectedCityId]
  );

  const value = useMemo<HawaIQContextValue>(
    () => ({
      cities,
      corridors: TRANSBOUNDARY_CORRIDORS,
      selectedCityId,
      selectedCity,
      selectCity,
      refreshLiveCity,
      isRefreshing,
      apiError,
      lastUpdated,
      household,
      updateHousehold,
      toggleFamilyMember,
    }),
    [
      cities,
      selectedCityId,
      selectedCity,
      selectCity,
      refreshLiveCity,
      isRefreshing,
      apiError,
      lastUpdated,
      household,
      updateHousehold,
      toggleFamilyMember,
    ]
  );

  return <HawaIQCtx.Provider value={value}>{children}</HawaIQCtx.Provider>;
}

export function useHawaIQ(): HawaIQContextValue {
  const ctx = useContext(HawaIQCtx);
  if (!ctx) {
    throw new Error('useHawaIQ must be used within a HawaIQProvider');
  }
  return ctx;
}
