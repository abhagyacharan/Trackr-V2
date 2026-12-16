import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // `next dev` would otherwise write AGENTS.md; this project uses CLAUDE.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // The island prefetches the four tabs in full (prefetch={true}); Next keeps them for
    // `static` (5 min), so a tab tap makes no server trip. They are thin: their data comes
    // from the offline client, which revalidates on its own. `dynamic` stays 0: a page that
    // renders state from the server (onboarding's steps) must not come back from a copy.
    staleTimes: { dynamic: 0, static: 300 },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // No one frames Trackr (clickjacking on sign-in and, later, delete account).
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Reset and verify links carry tokens in the URL: never send them to another site.
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Ignored on plain http (dev); the public site is https only, through the tunnel.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
    ];
  },
};

export default nextConfig;
