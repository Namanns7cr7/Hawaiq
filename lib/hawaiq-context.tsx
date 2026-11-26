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
import type { FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';

export interface HouseholdConfig {
  members: FamilyMemberRole[];
  schoolRun: boolean;
  officeCommute: boolean;
  commuteMode: 'transit-open' | 'transit-ac';
  outdoorExerciseMinutes: number;
  hasHepaPurifier: boolean;
  availableMask: MaskGrade;
  naturalVentilationPreferred: boolean;
}

interface HawaIQContextValue {
  cities: CityPollutionSnapshot[];
  corridors: TransboundaryCorridor[];
  selectedCityId: string;
  selectedCity: CityPollutionSnapshot;
  selectCity: (cityId: string) => void;
  refreshLiveCity: (cityId?: string) => Promise<void>;
  isRefreshing: boolean;
  household: HouseholdConfig;
  updateHousehold: (patch: Partial<HouseholdConfig>) => void;
  toggleFamilyMember: (role: FamilyMemberRole) => void;
}

const INITIAL_CITIES: CityPollutionSnapshot[] = GLOBAL_CITY_SEEDS.map((seed) =>
  buildCalibratedCitySnapshot(seed, { now: new Date('2026-11-26T09:00:00Z') })
);

const DEFAULT_HOUSEHOLD: HouseholdConfig = {
  members: ['adult', 'child', 'senior'],
  schoolRun: true,
  officeCommute: true,
  commuteMode: 'transit-ac',
  outdoorExerciseMinutes: 45,
  hasHepaPurifier: true,
  availableMask: 'kn95-kf94',
  naturalVentilationPreferred: false,
};

const HawaIQCtx = createContext<HawaIQContextValue | null>(null);

export function HawaIQProvider({ children }: { children: ReactNode }) {
  const [cities, setCities] = useState<CityPollutionSnapshot[]>(INITIAL_CITIES);
  const [selectedCityId, setSelectedCityId] = useState<string>('delhi');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [household, setHousehold] = useState<HouseholdConfig>(DEFAULT_HOUSEHOLD);

  // Hydrate stored household preferences and fetch live AQI telemetry on mount
  useEffect(() => {
    try {
      const savedCity = sessionStorage.getItem('hawaiq-city');
      if (savedCity && GLOBAL_CITY_SEEDS.some((s) => s.id === savedCity)) {
        setSelectedCityId(savedCity);
      }
      const savedHousehold = sessionStorage.getItem('hawaiq-household');
      if (savedHousehold) {
        const parsed = JSON.parse(savedHousehold);
        if (parsed && Array.isArray(parsed.members) && parsed.members.length > 0) {
          setHousehold((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshLiveCity = useCallback(
    async (targetId?: string) => {
      const id = targetId ?? selectedCityId;
      setIsRefreshing(true);
      try {
        const res = await fetch(`/api/aqi?cityId=${encodeURIComponent(id)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.cities) && data.cities.length > 0) {
            setCities(data.cities);
          } else if (data.activeCity) {
            setCities((prev) =>
              prev.map((c) => (c.id === data.activeCity.id ? data.activeCity : c))
            );
          }
        }
      } catch {
        // Keep calibrated snapshot on network failure
      } finally {
        setIsRefreshing(false);
      }
    },
    [selectedCityId]
  );

  useEffect(() => {
    void refreshLiveCity(selectedCityId);
  }, [selectedCityId, refreshLiveCity]);

  const selectCity = useCallback((cityId: string) => {
    setSelectedCityId(cityId);
    try {
      sessionStorage.setItem('hawaiq-city', cityId);
    } catch {
      // Ignore
    }
  }, []);

  const updateHousehold = useCallback((patch: Partial<HouseholdConfig>) => {
    setHousehold((prev) => {
      const next = { ...prev, ...patch };
      try {
        sessionStorage.setItem('hawaiq-household', JSON.stringify(next));
      } catch {
        // Ignore
      }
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
      try {
        sessionStorage.setItem('hawaiq-household', JSON.stringify(next));
      } catch {
        // Ignore
      }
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
