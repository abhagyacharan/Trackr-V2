import type { Metadata, Viewport } from 'next';
import './globals.css';
import { bigShoulders, sofiaSans, themeScript } from './fonts';
import { pwaMetadata, pwaViewport } from './pwa-metadata';

const description =
  'A phone-first gym tracker: log a lift in seconds and see if you are getting stronger.';

// Link previews carry no URL or image yet: the image comes with the public page (launch
// checklist 4.1), and an absolute URL would have to be read at request time, not baked at build.
export const metadata: Metadata = {
  title: 'Trackr',
  description,
  openGraph: { type: 'website', siteName: 'Trackr', title: 'Trackr', description },
  twitter: { card: 'summary', title: 'Trackr', description },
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
