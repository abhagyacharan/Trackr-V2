// Builds the service worker after `next build` (`pnpm build` runs `serwist build`).
// Serwist's configurator mode: it works with Turbopack, which Next 16 builds with by default,
// so the app build stays as it is (decisions 2026-12-14). Output: public/sw.js (gitignored).
import { generateGlobPatterns, serwist } from '@serwist/next/config';

export default await serwist({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  // Serwist's defaults plus the self-hosted fonts (next/font writes them to static/media).
  globPatterns: [...generateGlobPatterns('.next/'), '.next/static/media/**/*.woff2'],
  // No source maps; no dev-only pages (/dev/kit answers 404 in production, which would fail
  // the install). /api is never cached at all (sw.ts).
  globIgnores: ['**/*.map', '.next/server/app/dev/**'],
});
