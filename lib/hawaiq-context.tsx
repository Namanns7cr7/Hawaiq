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
import type { CityPollutionSnapshot, TransboundaryCorridor } from '@/lib/aqi/types';
import type { CommuteModeId, FamilyMemberRole, MaskGrade } from '@/lib/exposure/digital-twin';
import {
  isBudgetBandInr,
  isCommuteModeId,
  isFamilyMemberRole,
  isMaskGrade,
  isRecord,
  type BudgetBandInr,
} from '@/lib/validation/schemas';

export type { BudgetBandInr };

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

function sanitizeHydratedHousehold(raw: unknown): Partial<HouseholdConfig> | null {
  if (!isRecord(raw)) return null;
  const patch: Partial<HouseholdConfig> = {};

  if (typeof raw.presetName === 'string') patch.presetName = raw.presetName.slice(0, 80);
  if (Array.isArray(raw.members)) {
    const valid = raw.members.filter(isFamilyMemberRole);
    if (valid.length > 0) patch.members = Array.from(new Set(valid));
  }
  if (typeof raw.childrenCount === 'number' && Number.isFinite(raw.childrenCount)) {
    patch.childrenCount = Math.max(0, Math.min(10, Math.round(raw.childrenCount)));
  }
  if (typeof raw.schoolRun === 'boolean') patch.schoolRun = raw.schoolRun;
  if (typeof raw.officeCommute === 'boolean') patch.officeCommute = raw.officeCommute;
  if (isCommuteModeId(raw.commuteMode)) patch.commuteMode = raw.commuteMode;
  if (
    typeof raw.outdoorExerciseMinutes === 'number' &&
    Number.isFinite(raw.outdoorExerciseMinutes)
  ) {
    patch.outdoorExerciseMinutes = Math.max(0, Math.min(240, Math.round(raw.outdoorExerciseMinutes)));
  }
  if (typeof raw.morningRunHour === 'number' && Number.isFinite(raw.morningRunHour)) {
    patch.morningRunHour = Math.max(0, Math.min(23, Math.round(raw.morningRunHour)));
  }
  if (typeof raw.commuteHour === 'number' && Number.isFinite(raw.commuteHour)) {
    patch.commuteHour = Math.max(0, Math.min(23, Math.round(raw.commuteHour)));
  }
  if (typeof raw.hasHepaPurifier === 'boolean') patch.hasHepaPurifier = raw.hasHepaPurifier;
  if (isMaskGrade(raw.availableMask)) patch.availableMask = raw.availableMask;
  if (typeof raw.naturalVentilationPreferred === 'boolean') {
    patch.naturalVentilationPreferred = raw.naturalVentilationPreferred;
  }
  if (isBudgetBandInr(raw.monthlyBudgetInr)) patch.monthlyBudgetInr = raw.monthlyBudgetInr;

  return patch;
}

export function HawaIQProvider({ children }: { children: ReactNode }) {
  const [cities, setCities] = useState<CityPollutionSnapshot[]>(INITIAL_CITIES);
  const [selectedCityId, setSelectedCityId] = useState<string>('delhi');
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
    const savedCity = readPersisted('hawaiq-city');
    if (savedCity && GLOBAL_CITY_SEEDS.some((s) => s.id === savedCity)) {
      setSelectedCityId(savedCity);
      selectedCityIdRef.current = savedCity;
    }
    const savedHousehold = readPersisted('hawaiq-household');
    if (savedHousehold) {
      try {
        const parsed: unknown = JSON.parse(savedHousehold);
        const sanitized = sanitizeHydratedHousehold(parsed);
        if (sanitized) {
          setHousehold((prev) => ({ ...prev, ...sanitized }));
        }
      } catch {
        // Ignore malformed cache
      }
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

    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/aqi?cityId=${encodeURIComponent(id)}`, {
        signal: controller.signal,
      });
      if (seq !== requestSeqRef.current) return;

      if (!res.ok) {
        setApiError(
          `Live air quality service returned HTTP ${res.status}. Showing calibrated regional baseline instead of live sensor readings.`
        );
        return;
      }

      const data: unknown = await res.json();
      if (seq !== requestSeqRef.current || !isRecord(data)) return;

      if (Array.isArray(data.cities) && data.cities.length > 0) {
        setCities(data.cities as CityPollutionSnapshot[]);
      } else if (isRecord(data.activeCity) && typeof data.activeCity.id === 'string') {
        const updatedCity = data.activeCity as unknown as CityPollutionSnapshot;
        setCities((prev) => prev.map((c) => (c.id === updatedCity.id ? updatedCity : c)));
      }
      setApiError(null);
      setLastUpdated(typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString());
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (seq !== requestSeqRef.current) return;
      setApiError(
        'Unable to reach the live air quality API right now. Showing calibrated regional baseline rather than live measurements.'
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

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
