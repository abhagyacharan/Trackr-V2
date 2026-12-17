import localFont from 'next/font/local';

// The two typefaces, shared by the root layout and global-error (which renders its own <html>).

export const bigShoulders = localFont({
  src: './fonts/bigshoulders.woff2',
  weight: '500 900',
  variable: '--font-bigshoulders',
  display: 'swap',
});

export const sofiaSans = localFont({
  src: './fonts/sofiasans.woff2',
  weight: '400 800',
  variable: '--font-sofiasans',
  display: 'swap',
});

/** Light or dark before paint, from the system setting, and follows changes. */
export const themeScript = `(function(){var m=window.matchMedia('(prefers-color-scheme: light)');var r=document.documentElement;function s(){r.setAttribute('data-theme',m.matches?'light':'dark')}s();m.addEventListener('change',s)})();`;
