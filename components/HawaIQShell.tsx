'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  Globe2,
  Home,
  Menu,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { getAqiBand } from '@/lib/aqi/epa';
import { useHawaIQ } from '@/lib/hawaiq-context';
import { useTheme } from '@/lib/theme-provider';

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Globe2;
}

export const HAWAIQ_NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Overview & Globe',
    shortLabel: 'Overview',
    icon: Globe2,
  },
  {
    href: '/planner',
    label: 'Daily Planner',
    shortLabel: 'Daily Planner',
    icon: CalendarClock,
  },
  {
    href: '/twin',
    label: 'Exposure Twin',
    shortLabel: 'Exposure Twin',
    icon: Activity,
  },
  {
    href: '/home-lab',
    label: 'Indoor Air Lab',
    shortLabel: 'Indoor Air Lab',
    icon: Home,
  },
  {
    href: '/assistant',
    label: 'Ask HawaIQ',
    shortLabel: 'Ask HawaIQ',
    icon: Bot,
  },
];

export function HawaIQShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const { cities, selectedCity, selectCity, refreshLiveCity, isRefreshing, apiError, lastUpdated } =
    useHawaIQ();
  const { theme, toggle } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const band = getAqiBand(selectedCity.aqi);
  const updatedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="relative min-h-screen bg-bg text-text">
      {/* Subtle atmospheric backdrop — clean navy-slate without distracting blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(120% 70% at 50% -10%, rgba(28, 52, 74, 0.28) 0%, #070d12 62%)'
              : undefined,
        }}
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-border bg-[var(--navbg)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link
              href="/"
              aria-label="HawaIQ Home"
              className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <Logo size={32} showTag />
            </Link>

            {/* Active City Quick Switcher */}
            <div className="hidden items-center gap-2 rounded-xl border border-border bg-surface2 px-2.5 py-1.5 sm:flex">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: band.color }}
              />
              <label htmlFor="global-city-select" className="sr-only">
                Active City
              </label>
              <select
                id="global-city-select"
                aria-label="Active City"
                value={selectedCity.id}
                onChange={(e) => selectCity(e.target.value)}
                className="cursor-pointer bg-transparent text-xs font-semibold text-text outline-none"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#0b131b] text-slate-100">
                    {c.name}, {c.country} · AQI {c.aqi}
                  </option>
                ))}
              </select>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <span className="font-mono text-[11px] font-medium text-muted">
                PM2.5 {selectedCity.pm25}
              </span>
              <button
                type="button"
                onClick={() => void refreshLiveCity(selectedCity.id)}
                aria-label="Refresh live air quality data"
                title="Refresh air quality data"
                className="rounded-md p-1 text-muted transition-colors hover:bg-white/10 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-lime' : ''}`} />
              </button>
            </div>
          </div>

          {/* Primary Product Navigation */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-1 xl:flex">
            {HAWAIQ_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/'
                  ? pathname === '/' || pathname === '/intelligence'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                    isActive
                      ? 'bg-white/10 text-text border border-white/15'
                      : 'text-muted hover:bg-surface2 hover:text-text border border-transparent'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-lime' : ''}`} />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Status & Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <div
              data-testid="data-freshness-badge"
              className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium md:flex ${
                apiError
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : selectedCity.source.isLive
                    ? 'border-border bg-surface2 text-muted'
                    : 'border-amber-500/25 bg-amber-500/10 text-amber-200'
              }`}
              title={apiError || selectedCity.source.stationNote}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiError
                    ? 'bg-amber-400'
                    : selectedCity.source.isLive
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                }`}
              />
              <span>
                {apiError
                  ? 'Offline · Reference baseline'
                  : selectedCity.source.isLive
                    ? `Live CAMS${updatedTime ? ` · ${updatedTime}` : ''}`
                    : 'Reference baseline'}
              </span>
            </div>

            <button
              type="button"
              onClick={toggle}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Quick Screen Strip */}
        <nav
          aria-label="Mobile quick navigation"
          className="cx-scroll flex items-center gap-1.5 overflow-x-auto border-t border-border/70 px-4 py-2 xl:hidden"
        >
          {HAWAIQ_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/' || pathname === '/intelligence'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                  isActive
                    ? 'border border-white/20 bg-white/10 text-text'
                    : 'border border-border bg-surface2 text-muted hover:text-text'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-lime' : ''}`} aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-border bg-[#0b131b] px-4 py-4 text-slate-100 xl:hidden">
            <div className="mb-3">
              <label htmlFor="mobile-city-select" className="mb-1.5 block text-xs font-medium text-slate-400">
                Your location
              </label>
              <select
                id="mobile-city-select"
                value={selectedCity.id}
                onChange={(e) => {
                  selectCity(e.target.value);
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-xl border border-white/15 bg-[#111c26] px-3 py-2.5 text-sm font-semibold text-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country} — AQI {c.aqi} (PM2.5 {c.pm25} µg/m³)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {HAWAIQ_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === '/'
                    ? pathname === '/' || pathname === '/intelligence'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${isActive ? 'text-lime' : ''}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Honest API Failure / Offline Banner (only shown when live fetch fails) */}
      {apiError && (
        <div
          role="status"
          data-testid="api-offline-banner"
          className="relative z-20 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-200"
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 sm:px-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{apiError}</span>
            </span>
            <button
              type="button"
              onClick={() => void refreshLiveCity(selectedCity.id)}
              className="shrink-0 rounded-md border border-amber-400/30 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/15"
            >
              Retry live fetch
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content" className="relative z-10">
        {children}
      </main>

      {/* Clean Editorial Footer */}
      <footer className="relative z-10 mt-14 border-t border-border bg-card/80 py-7 text-xs text-muted backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-semibold text-text">HawaIQ — Personal &amp; Family Air Quality Intelligence</div>
            <p className="mt-1 text-[11.5px] text-muted">
              Earth textures: NASA Blue Marble &amp; Black Marble (public domain). Live atmospheric data via Open-Meteo Copernicus CAMS &amp; Google Air Quality API. Dosimetry estimates follow US EPA Exposure Factors Handbook Ch. 6 &amp; ASHRAE 62.2.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              WHO 24h PM2.5: 15 µg/m³
            </span>
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              US EPA 2024 AQI
            </span>
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              Informational, non-clinical
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
