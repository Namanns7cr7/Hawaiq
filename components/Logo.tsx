'use client';

export function Logo({ size = 32, showTag = false }: { size?: number; showTag?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
        <rect width="64" height="64" rx="18" fill="#061410" stroke="rgba(52,211,153,0.35)" strokeWidth="2" />
        <circle
          cx="32"
          cy="32"
          r="20"
          stroke="url(#hawaiq-grad)"
          strokeWidth="3.5"
          strokeDasharray="102 26"
          strokeLinecap="round"
        />
        <path d="M18 35c5-6 11-6 16 0s11 6 16 0" stroke="#34d399" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M21 26c4-4.5 9-4.5 13 0s9 4.5 13 0" stroke="#2dd4bf" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
        <circle cx="46" cy="20" r="3.8" fill="#fbbf24" />
        <defs>
          <linearGradient id="hawaiq-grad" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#34d399" />
            <stop offset="0.55" stopColor="#2dd4bf" />
            <stop offset="1" stopColor="#818cf8" />
          </linearGradient>
        </defs>
      </svg>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[19px] font-extrabold tracking-[-0.03em] text-text">
          Hawa<span className="text-lime">IQ</span>
        </span>
        {showTag && (
          <span className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted">
            Atmospheric AI
          </span>
        )}
      </span>
    </span>
  );
}
