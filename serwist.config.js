// Builds the service worker after `next build` (`pnpm build` runs `serwist build`).
// Serwist's configurator mode: it works with Turbopack, which Next 16 builds with by default,
// so the app build stays as it is (decisions 2026-12-14). Output: public/sw.js (gitignored).
import { readFileSync } from 'node:fs';
import { generateGlobPatterns, serwist } from '@serwist/next/config';

export default await serwist({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  // Serwist's defaults plus the self-hosted fonts (next/font writes them to static/media).
  globPatterns: [...generateGlobPatterns('.next/'), '.next/static/media/**/*.woff2'],
  // No source maps; no dev-only pages (/dev/kit answers 404 in production, which would fail
  // the install). /api is never cached at all (sw.ts).
  globIgnores: ['**/*.map', '.next/server/app/dev/**', 'public/landing/preview.jpg'],
  // The website's 3D library is only for signed-out visitors to /: an installed app never
  // downloads it. Chunk names are hashes, so it is known by what is inside. (These run before
  // Serwist rewrites the addresses, so they are still paths under .next/.)
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.filter((e) => !(e.size > 300_000 && isThree(e.url))),
      warnings: [],
    }),
  ],
});

function isThree(url) {
  return url.endsWith('.js') && readFileSync(url, 'utf8').includes('WebGLRenderer');
}
