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

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Globe2;
}

const HAWAIQ_NAV_ITEMS: NavItem[] = [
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

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime';

/** "/" also owns the legacy "/intelligence" path; other items match by prefix. */
export function isNavItemActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' || pathname === '/intelligence' : pathname.startsWith(href);
}

type Freshness = 'offline' | 'live' | 'reference';

const FRESHNESS_STYLES: Record<Freshness, { badge: string; dot: string }> = {
  offline: { badge: 'border-amber-500/30 bg-amber-500/10 text-amber-300', dot: 'bg-amber-400' },
  live: { badge: 'border-border bg-surface2 text-muted', dot: 'bg-emerald-400' },
  reference: { badge: 'border-amber-500/25 bg-amber-500/10 text-amber-200', dot: 'bg-amber-400' },
};

function freshnessLabel(freshness: Freshness, updatedTime: string | null): string {
  if (freshness === 'offline') return 'Offline · Reference baseline';
  if (freshness === 'reference') return 'Reference baseline';
  return updatedTime ? `Live CAMS · ${updatedTime}` : 'Live CAMS';
}

function DataFreshnessBadge({
  apiError,
  isLive,
  stationNote,
  lastUpdated,
}: {
  apiError: string | null;
  isLive: boolean;
  stationNote: string;
  lastUpdated: string | null;
}) {
  const freshness: Freshness = apiError ? 'offline' : isLive ? 'live' : 'reference';
  const styles = FRESHNESS_STYLES[freshness];
  const updatedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;
  return (
    <div
      data-testid="data-freshness-badge"
      className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium md:flex ${styles.badge}`}
      title={apiError || stationNote}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
      <span>{freshnessLabel(freshness, updatedTime)}</span>
    </div>
  );
}

function DesktopCitySwitcher() {
  const { cities, selectedCity, selectCity, refreshLiveCity, isRefreshing } = useHawaIQ();
  const band = getAqiBand(selectedCity.aqi);
  return (
    <div className="hidden items-center gap-2 rounded-xl border border-border bg-surface2 px-2.5 py-1.5 sm:flex">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: band.color }} />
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
      <span className="font-mono text-[11px] font-medium text-muted">PM2.5 {selectedCity.pm25}</span>
      <button
        type="button"
        onClick={() => void refreshLiveCity(selectedCity.id)}
        aria-label="Refresh live air quality data"
        title="Refresh air quality data"
        className={`rounded-md p-1 text-muted transition-colors hover:bg-white/10 hover:text-text ${FOCUS_RING}`}
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-lime' : ''}`} />
      </button>
    </div>
  );
}

function PrimaryNav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Primary Navigation" className="hidden items-center gap-1 xl:flex">
      {HAWAIQ_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = isNavItemActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${FOCUS_RING} ${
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
  );
}

function MobileQuickNav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="cx-scroll flex items-center gap-1.5 overflow-x-auto border-t border-border/70 px-4 py-2 xl:hidden"
    >
      {HAWAIQ_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = isNavItemActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={onNavigate}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${FOCUS_RING} ${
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
  );
}

function MobileDrawer({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const { cities, selectedCity, selectCity } = useHawaIQ();
  return (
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
            onClose();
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
          const isActive = isNavItemActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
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
  );
}

function OfflineBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="status"
      data-testid="api-offline-banner"
      className="relative z-20 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-200"
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 sm:px-2">
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>{message}</span>
        </span>
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-md border border-amber-400/30 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/15"
        >
          Retry live fetch
        </button>
      </div>
    </div>
  );
}

const FOOTER_BADGES = ['WHO 24h PM2.5: 15 µg/m³', 'US EPA 2024 AQI', 'Informational, non-clinical'];

function SiteFooter() {
  return (
    <footer className="relative z-10 mt-14 border-t border-border bg-card/80 py-7 text-xs text-muted backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
        <div>
          <div className="font-semibold text-text">HawaIQ — Personal &amp; Family Air Quality Intelligence</div>
          <p className="mt-1 text-[11.5px] text-muted">
            Earth textures: NASA Blue Marble &amp; Black Marble (public domain). Live atmospheric data via Open-Meteo Copernicus CAMS &amp; Google Air Quality API. Dosimetry estimates follow US EPA Exposure Factors Handbook Ch. 6 &amp; ASHRAE 62.2.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 font-mono text-[11px]">
          {FOOTER_BADGES.map((badge) => (
            <span key={badge} className="rounded-md border border-border bg-surface2 px-2.5 py-1">
              {badge}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}

const ICON_BUTTON = `flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 ${FOCUS_RING}`;

export function HawaIQShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const { selectedCity, refreshLiveCity, apiError, lastUpdated } = useHawaIQ();
  const { theme, toggle } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMenu = () => setMobileMenuOpen(false);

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

      <header className="sticky top-0 z-50 border-b border-border bg-[var(--navbg)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link href="/" aria-label="HawaIQ Home" className={`shrink-0 rounded-xl ${FOCUS_RING}`}>
              <Logo size={32} showTag />
            </Link>
            <DesktopCitySwitcher />
          </div>

          <PrimaryNav pathname={pathname} />

          <div className="flex shrink-0 items-center gap-2">
            <DataFreshnessBadge
              apiError={apiError}
              isLive={selectedCity.source.isLive}
              stationNote={selectedCity.source.stationNote}
              lastUpdated={lastUpdated}
            />
            <button
              type="button"
              onClick={toggle}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className={`${ICON_BUTTON} text-muted transition-colors hover:text-text`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`${ICON_BUTTON} text-text xl:hidden`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <MobileQuickNav pathname={pathname} onNavigate={closeMenu} />
        {mobileMenuOpen && <MobileDrawer pathname={pathname} onClose={closeMenu} />}
      </header>

      {/* Honest API Failure / Offline Banner (only shown when live fetch fails) */}
      {apiError && <OfflineBanner message={apiError} onRetry={() => void refreshLiveCity(selectedCity.id)} />}

      <main id="main-content" className="relative z-10">
        {children}
      </main>

      <SiteFooter />
    </div>
  );
}
