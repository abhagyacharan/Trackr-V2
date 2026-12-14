import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  // #141312 is the dark `--background` token. A web manifest cannot read CSS variables,
  // so this is the one allowed literal; keep it equal to tokens.css.
  const background = '#141312';
  return {
    name: 'Trackr',
    short_name: 'Trackr',
    description:
      'A phone-first gym tracker: log a lift in seconds and see if you are getting stronger.',
    start_url: '/today',
    scope: '/',
    display: 'standalone',
    background_color: background,
    theme_color: background,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
