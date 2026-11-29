'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { getAqiBand } from '@/lib/aqi/epa';
import type { CityPollutionSnapshot } from '@/lib/aqi/types';

export interface CityDirectoryCardProps {
  cities: CityPollutionSnapshot[];
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
}

export function CityDirectoryCard({
  cities,
  selectedCityId,
  onSelectCity,
}: CityDirectoryCardProps) {
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [citySearch, setCitySearch] = useState<string>('');
  const [sortBy, setSortBy] = useState<'high' | 'low' | 'name'>('high');

  const regions = useMemo(() => {
    const set = new Set(cities.map((c) => c.region));
    return ['ALL', ...Array.from(set)];
  }, [cities]);

  const filteredCities = useMemo(() => {
    const query = citySearch.trim().toLowerCase();
    const list = cities.filter((c) => {
      if (regionFilter !== 'ALL' && c.region !== regionFilter) return false;
      if (query && !c.name.toLowerCase().includes(query) && !c.country.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
    if (sortBy === 'high') list.sort((a, b) => b.aqi - a.aqi);
    if (sortBy === 'low') list.sort((a, b) => a.aqi - b.aqi);
    if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [cities, regionFilter, citySearch, sortBy]);

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-text">
            Choose a location ({filteredCities.length} cities)
          </h2>
          <p className="text-xs text-muted">
            Click any city to focus the globe and update your briefing
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <label htmlFor="city-search-input" className="sr-only">
            Search cities
          </label>
          <input
            id="city-search-input"
            data-testid="city-search-input"
            type="text"
            value={citySearch}
            onChange={(e) => setCitySearch(e.target.value)}
            placeholder="Search city or country…"
            className="w-full rounded-lg border border-border bg-surface2 py-1.5 pl-8 pr-3 text-xs text-text placeholder:text-muted focus-visible:border-lime focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="region-filter" className="sr-only">
            Filter by region
          </label>
          <select
            id="region-filter"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-lg border border-border bg-[#0b131b] px-2 py-1.5 text-xs font-medium text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            {regions.map((r) => (
              <option key={r} value={r}>
                {r === 'ALL' ? 'All Regions' : r}
              </option>
            ))}
          </select>
          <label htmlFor="city-sort" className="sr-only">
            Sort cities
          </label>
          <select
            id="city-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'high' | 'low' | 'name')}
            className="rounded-lg border border-border bg-[#0b131b] px-2 py-1.5 text-xs font-medium text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            <option value="high">Highest AQI</option>
            <option value="low">Cleanest</option>
            <option value="name">A–Z</option>
          </select>
        </div>
      </div>

      <ul
        data-testid="global-city-list"
        className="cx-scroll mt-3 max-h-[260px] space-y-1 overflow-y-auto pr-1"
        aria-label="Global Cities Air Quality List"
      >
        {filteredCities.length === 0 ? (
          <li className="rounded-xl border border-border bg-surface2 px-3 py-4 text-center text-xs text-muted">
            No matching city found in the 28-city monitoring mesh.
          </li>
        ) : (
          filteredCities.map((c) => {
            const cBand = getAqiBand(c.aqi);
            const isSelected = c.id === selectedCityId;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  data-testid={`city-row-${c.id}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectCity(c.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                    isSelected
                      ? 'border border-white/25 bg-white/10'
                      : 'border border-transparent bg-surface2 hover:border-border hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-text">
                        {c.name}, {c.country}
                      </span>
                      <span className="font-mono text-[10px] text-muted">{c.region}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-muted">
                      PM2.5 {c.pm25} µg/m³ · PM10 {c.pm10} µg/m³
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold"
                    style={{ backgroundColor: cBand.bgSoft, color: cBand.color }}
                  >
                    AQI {c.aqi}
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
