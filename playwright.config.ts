import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets parallel worktrees run e2e side by side.
const port = Number(process.env.E2E_PORT ?? 3100);
// The fake Google (tests/fake-google/server.mjs): 3199 by default, E2E_PORT + 99 otherwise.
const fakeGooglePort = Number(process.env.FAKE_GOOGLE_PORT ?? port + 99);
const fakeGoogle = `http://127.0.0.1:${fakeGooglePort}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'on-first-retry' },
  projects: [
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  // Production build + start: tests what ships. Needs the dev Postgres (pnpm db:up); migrates it first.
  webServer: [
    {
      command: 'node tests/fake-google/server.mjs',
      url: `${fakeGoogle}/__health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: { FAKE_GOOGLE_PORT: String(fakeGooglePort) },
    },
    {
      command: 'pnpm db:migrate && pnpm build && pnpm start',
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      env: {
        PORT: String(port),
        HOSTNAME: '127.0.0.1',
        DATABASE_URL:
          process.env.DATABASE_URL ?? 'postgres://trackr:trackr@127.0.0.1:5434/trackr_dev',
        BETTER_AUTH_SECRET:
          process.env.BETTER_AUTH_SECRET ?? 'e2e-only-secret-e2e-only-secret-0123456789',
        BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
        // Emails stay in the in-memory outbox; tests read links from GET /api/dev/outbox.
        ENABLE_DEV_OUTBOX: '1',
        RESEND_API_KEY: '',
        // Fitbit through the fake Google; no job tick (the tests drive the sync).
        GOOGLE_HEALTH_CLIENT_ID: 'e2e-health-client',
        GOOGLE_HEALTH_CLIENT_SECRET: 'e2e-health-secret',
        TOKEN_ENC_KEY: Buffer.alloc(32, 7).toString('base64'),
        GOOGLE_OAUTH_URL: fakeGoogle,
        GOOGLE_TOKEN_URL: fakeGoogle,
        GOOGLE_HEALTH_API_URL: fakeGoogle,
        DISABLE_JOBS: '1',
      },
    },
  ],
});
