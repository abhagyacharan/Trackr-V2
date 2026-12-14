import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { pwaMetadata, pwaViewport } from './pwa-metadata';

const bigShoulders = localFont({
  src: './fonts/bigshoulders.woff2',
  weight: '500 900',
  variable: '--font-bigshoulders',
  display: 'swap',
});

const sofiaSans = localFont({
  src: './fonts/sofiasans.woff2',
  weight: '400 800',
  variable: '--font-sofiasans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Trackr',
  description:
    'A phone-first gym tracker: log a lift in seconds and see if you are getting stronger.',
  ...pwaMetadata,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark light',
  ...pwaViewport,
};

// Runs before paint: dark by default, light when the system asks for it, and follows changes.
const themeScript = `(function(){var m=window.matchMedia('(prefers-color-scheme: light)');var r=document.documentElement;function s(){r.setAttribute('data-theme',m.matches?'light':'dark')}s();m.addEventListener('change',s)})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${bigShoulders.variable} ${sofiaSans.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-background font-body text-base text-ink">{children}</body>
    </html>
  );
}
