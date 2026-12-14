import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'next-env.d.ts',
    'docs/**',
    'spikes/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    '.claude/**',
    // built by `serwist build`
    'public/sw.js',
  ]),
]);
