import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // `next dev` would otherwise write AGENTS.md; this project uses CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
