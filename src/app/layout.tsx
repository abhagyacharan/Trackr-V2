import type { Metadata, Viewport } from 'next';
import './globals.css';
import { bigShoulders, sofiaSans, themeScript } from './fonts';
import { pwaMetadata, pwaViewport } from './pwa-metadata';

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
