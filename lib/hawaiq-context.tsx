'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  GLOBAL_CITY_SEEDS,
  TRANSBOUNDARY_CORRIDORS,
  buildCalibratedCitySnapshot,
} from '@/lib/aqi/cities';
import { mergeCitySnapshots, parseAqiApiResponse } from '@/lib/aqi/snapshot-guard';
import type { CityPollutionSnapshot, TransboundaryCorridor } from '@/lib/aqi/types';
import type { FamilyMemberRole } from '@/lib/exposure/digital-twin';
import {
  DEFAULT_HOUSEHOLD,
  sanitizeHouseholdPatch,
  toggleMember,
  type HouseholdConfig,
} from '@/lib/household/household-config';

export type { BudgetBandInr, HouseholdConfig } from '@/lib/household/household-config';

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

const STORAGE_KEYS = { city: 'hawaiq-city', household: 'hawaiq-household' } as const;
const DEFAULT_CITY_ID = 'delhi';

/** Fixed reference time so server and client render identical initial markup. */
const INITIAL_CITIES: CityPollutionSnapshot[] = GLOBAL_CITY_SEEDS.map((seed) =>
  buildCalibratedCitySnapshot(seed, { now: new Date('2026-11-26T09:00:00Z') })
);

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

function readPersistedHousehold(): Partial<HouseholdConfig> | null {
  const saved = readPersisted(STORAGE_KEYS.household);
  if (!saved) return null;
  try {
    return sanitizeHouseholdPatch(JSON.parse(saved));
  } catch {
    return null; // Ignore malformed cache
  }
}

const HTTP_ERROR_MESSAGE = (status: number) =>
  `Live air quality service returned HTTP ${status}. Showing calibrated regional baseline instead of live sensor readings.`;
const NETWORK_ERROR_MESSAGE =
  'Unable to reach the live air quality API right now. Showing calibrated regional baseline rather than live measurements.';

export function HawaIQProvider({ children }: { children: ReactNode }) {
  const [cities, setCities] = useState<CityPollutionSnapshot[]>(INITIAL_CITIES);
  const [selectedCityId, setSelectedCityId] = useState<string>(DEFAULT_CITY_ID);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [household, setHousehold] = useState<HouseholdConfig>(DEFAULT_HOUSEHOLD);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const selectedCityIdRef = useRef<string>(selectedCityId);
  selectedCityIdRef.current = selectedCityId;
  const requestSeqRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Hydrate stored household preferences across reloads and navigation
  useEffect(() => {
    const savedCity = readPersisted(STORAGE_KEYS.city);
    if (savedCity && GLOBAL_CITY_SEEDS.some((s) => s.id === savedCity)) {
      setSelectedCityId(savedCity);
      selectedCityIdRef.current = savedCity;
    }
    const savedHousehold = readPersistedHousehold();
    if (savedHousehold) {
      setHousehold((prev) => ({ ...prev, ...savedHousehold }));
    }
    setHydrated(true);

    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const refreshLiveCity = useCallback(async (targetId?: string) => {
    const id = targetId ?? selectedCityIdRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seq = ++requestSeqRef.current;
    const isStale = () => seq !== requestSeqRef.current;

    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/aqi?cityId=${encodeURIComponent(id)}`, { signal: controller.signal });
      if (isStale()) return;
      if (!res.ok) {
        setApiError(HTTP_ERROR_MESSAGE(res.status));
        return;
      }

      const parsed = parseAqiApiResponse(await res.json());
      if (isStale() || !parsed) return;
      setCities((prev) => mergeCitySnapshots(prev, parsed.snapshots));
      setApiError(null);
      setLastUpdated(parsed.fetchedAt);
    } catch (err) {
      if ((err instanceof Error && err.name === 'AbortError') || isStale()) return;
      setApiError(NETWORK_ERROR_MESSAGE);
    } finally {
      if (!isStale()) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void refreshLiveCity(selectedCityId);
  }, [hydrated, selectedCityId, refreshLiveCity]);

  const selectCity = useCallback((cityId: string) => {
    setSelectedCityId(cityId);
    writePersisted(STORAGE_KEYS.city, cityId);
  }, []);

  const commitHousehold = useCallback((update: (prev: HouseholdConfig) => HouseholdConfig) => {
    setHousehold((prev) => {
      const next = update(prev);
      writePersisted(STORAGE_KEYS.household, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateHousehold = useCallback(
    (patch: Partial<HouseholdConfig>) => commitHousehold((prev) => ({ ...prev, ...patch })),
    [commitHousehold]
  );

  const toggleFamilyMember = useCallback(
    (role: FamilyMemberRole) =>
      commitHousehold((prev) => ({ ...prev, members: toggleMember(prev.members, role) })),
    [commitHousehold]
  );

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
