'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  CalendarClock,
  Globe2,
  Home,
  Menu,
  RefreshCw,
  ShieldCheck,
  Sun,
  Moon,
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
  badge?: string;
}

export const HAWAIQ_NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Global Pollution Intelligence',
    shortLabel: '1. Global Globe',
    icon: Globe2,
  },
  {
    href: '/planner',
    label: 'AI Family Routine Planner',
    shortLabel: '2. Family Planner',
    icon: CalendarClock,
  },
  {
    href: '/twin',
    label: 'Exposure Digital Twin',
    shortLabel: '3. Digital Twin',
    icon: Activity,
  },
  {
    href: '/home-lab',
    label: 'Home Air Lab',
    shortLabel: '4. Home Air Lab',
    icon: Home,
  },
  {
    href: '/assistant',
    label: 'HawaIQ Assistant',
    shortLabel: '5. AI Assistant',
    icon: Bot,
  },
];

export function HawaIQShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const { cities, selectedCity, selectCity, refreshLiveCity, isRefreshing } = useHawaIQ();
  const { theme, toggle } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const band = getAqiBand(selectedCity.aqi);

  return (
    <div className="relative min-h-screen bg-bg text-text">
      {/* Ambient Living-World Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(110% 80% at 50% -10%, rgba(16, 48, 38, 0.55) 0%, rgba(5, 12, 10, 0.96) 55%, #030709 100%)'
              : undefined,
        }}
      >
        <div
          className="absolute -right-[10%] -top-[14%] h-[46vw] max-h-[620px] w-[46vw] max-w-[620px] rounded-full opacity-60"
          style={{
            background: `radial-gradient(circle, ${band.bgSoft}, transparent 68%)`,
          }}
        />
        <div
          className="absolute -bottom-[16%] -left-[10%] h-[44vw] max-h-[560px] w-[44vw] max-w-[560px] rounded-full opacity-50"
          style={{
            background: 'radial-gradient(circle, var(--glow-a), transparent 68%)',
          }}
        />
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-border bg-[var(--navbg)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              aria-label="HawaIQ Home — Global Pollution Intelligence"
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <Logo size={34} showTag />
            </Link>

            {/* Active City Quick Switcher Pill */}
            <div className="hidden items-center gap-2 rounded-full border border-border bg-surface2 px-3 py-1.5 sm:flex">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: band.color, boxShadow: `0 0 10px ${band.color}` }}
              />
              <label htmlFor="global-city-select" className="sr-only">
                Active City
              </label>
              <select
                id="global-city-select"
                aria-label="Active City"
                value={selectedCity.id}
                onChange={(e) => selectCity(e.target.value)}
                className="bg-transparent text-xs font-bold text-text outline-none cursor-pointer"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#07130f] text-white">
                    {c.name}, {c.country} (AQI {c.aqi})
                  </option>
                ))}
              </select>
              <span
                className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold"
                style={{ backgroundColor: band.bgSoft, color: band.color }}
              >
                PM2.5 {selectedCity.pm25}
              </span>
              <button
                type="button"
                onClick={() => void refreshLiveCity(selectedCity.id)}
                aria-label="Refresh live air quality data"
                title="Refresh live air quality telemetry"
                className="rounded-md p-1 text-muted transition-colors hover:bg-white/10 hover:text-text"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-lime' : ''}`} />
              </button>
            </div>
          </div>

          {/* 5 Primary Product Screen Links */}
          <nav aria-label="HawaIQ Product Screens" className="hidden items-center gap-1 xl:flex">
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
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-lime text-[#07150f] shadow-glow-lime'
                      : 'text-muted hover:bg-surface2 hover:text-text'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Utilities: Data Source Provenance & Theme Toggle */}
          <div className="flex items-center gap-2">
            <div
              className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 md:flex"
              title={selectedCity.source.stationNote}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>{selectedCity.source.isLive ? 'Live CAMS / API' : 'Grounded Diurnal Grid'}</span>
            </div>

            <button
              type="button"
              onClick={toggle}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface2 text-muted transition-colors hover:text-text"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface2 text-text xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Horizontal Screen Strip so all 5 screens are always 1 tap away */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-border/60 px-4 py-2 xl:hidden">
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
                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-lime text-[#07150f]'
                    : 'border border-border bg-surface2 text-muted hover:text-text'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>

        {/* Mobile Drawer with City Picker */}
        {mobileMenuOpen && (
          <div className="border-t border-border bg-[#06110d] px-4 py-4 text-white xl:hidden">
            <div className="mb-3">
              <label htmlFor="mobile-city-select" className="mb-1 block text-xs font-semibold text-muted">
                Select Active Global City
              </label>
              <select
                id="mobile-city-select"
                value={selectedCity.id}
                onChange={(e) => {
                  selectCity(e.target.value);
                  setMobileMenuOpen(false);
                }}
                className="w-full rounded-xl border border-border bg-[#0b1c15] px-3 py-2.5 text-sm font-bold text-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country} — AQI {c.aqi} (PM2.5 {c.pm25} µg/m³)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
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
                    className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold ${
                      isActive ? 'bg-lime text-[#07150f]' : 'text-white/80 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main id="main-content" className="relative z-10">
        {children}
      </main>

      {/* Footer with Data Provenance & Attribution */}
      <footer className="relative z-10 mt-16 border-t border-border bg-[rgba(4,10,8,0.75)] py-8 text-xs text-muted backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-bold text-text">
              HawaIQ — GenAI Family Air-Pollution Intelligence Platform
            </div>
            <p className="mt-1 text-[11.5px] text-muted">
              Earth imagery: NASA Blue Marble &amp; Black Marble (public domain). Live atmospheric data via Open-Meteo Copernicus CAMS &amp; Google Air Quality API. Dosimetry &amp; mass-balance models use US EPA Exposure Factors Handbook Ch. 6 &amp; ASHRAE 62.2.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 font-mono text-[11px]">
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              WHO 24-h PM2.5 = 15 µg/m³
            </span>
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              US EPA 2024 Breakpoints
            </span>
            <span className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              Non-Clinical Decision Support
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
