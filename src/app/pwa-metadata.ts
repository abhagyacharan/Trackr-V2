import type { Metadata, Viewport } from 'next';

/** Merge into the root layout's `metadata`: installed-app behaviour on iOS and the home-screen icon. */
export const pwaMetadata: Metadata = {
  appleWebApp: { capable: true, title: 'Trackr', statusBarStyle: 'black-translucent' },
  icons: { apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }] },
};

/**
 * Merge into the root layout's `viewport`. `viewportFit: 'cover'` lets the shell use the
 * safe-area insets (the black-translucent status bar and the home indicator).
 * The theme colours are the `--background` values of the two themes (browser chrome cannot read CSS variables).
 */
export const pwaViewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#141312' },
    { media: '(prefers-color-scheme: light)', color: '#E8E6E1' },
  ],
};
