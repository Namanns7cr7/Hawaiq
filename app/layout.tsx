import type { Metadata, Viewport } from 'next';
import type { CSSProperties } from 'react';
import './globals.css';
import { ThemeProvider } from '@/lib/theme-provider';
import { HawaIQProvider } from '@/lib/hawaiq-context';
import { HawaIQShell } from '@/components/HawaIQShell';

export const metadata: Metadata = {
  title: 'HawaIQ — GenAI Family Air-Pollution Intelligence Platform',
  description:
    'Real-time 3D atmospheric pollution intelligence, Gemini-powered family routine planner, deterministic Exposure Digital Twin, Home Air Lab CADR calculator, and grounded AI assistant.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f9fc' },
    { media: '(prefers-color-scheme: dark)', color: '#050c0a' },
  ],
};

const themeScript = `
(function(){try{
  var s=sessionStorage.getItem('hawaiq-theme');
  var d=s ? s==='dark' : true;
  if(d) document.documentElement.classList.add('dark');
}catch(e){}})();
`;

const FONT_VARIABLES: CSSProperties & Record<`--font-${'display' | 'sans' | 'mono'}`, string> = {
  '--font-display': "'Bricolage Grotesque', 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
  '--font-sans': "'Manrope', 'Inter', 'Segoe UI', system-ui, sans-serif",
  '--font-mono': "'JetBrains Mono', 'Cascadia Code', ui-monospace, monospace",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="dark"
      style={FONT_VARIABLES}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-lime focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[#0c1d15]"
        >
          Skip to content
        </a>
        <ThemeProvider>
          <HawaIQProvider>
            <HawaIQShell>{children}</HawaIQShell>
          </HawaIQProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
