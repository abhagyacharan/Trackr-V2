// `pnpm dev` with Fitbit through the fake Google (tests/fake-google/server.mjs), for looking at
// 3a, 4f and 4g in a browser without a real Google account. Dev only: the base-URL overrides are
// refused when BETTER_AUTH_URL is https. Ports: the app on 3002, the fake on 3299.
import { spawn } from 'node:child_process';

const fakePort = '3299';
const fake = `http://127.0.0.1:${fakePort}`;
const children = [];

function run(cmd, args, env) {
  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  });
  children.push(child);
  child.on('exit', (code) => {
    for (const c of children) if (c !== child) c.kill();
    process.exit(code ?? 0);
  });
}

run('node', ['tests/fake-google/server.mjs'], { FAKE_GOOGLE_PORT: fakePort });
run('pnpm', ['exec', 'next', 'dev', '-p', '3002'], {
  BETTER_AUTH_URL: 'http://localhost:3002',
  GOOGLE_HEALTH_CLIENT_ID: 'e2e-health-client',
  GOOGLE_HEALTH_CLIENT_SECRET: 'e2e-health-secret',
  // A fixed, public test key: only ever for data from the fake.
  TOKEN_ENC_KEY: Buffer.alloc(32, 7).toString('base64'),
  GOOGLE_OAUTH_URL: fake,
  GOOGLE_TOKEN_URL: fake,
  GOOGLE_HEALTH_API_URL: fake,
  DISABLE_JOBS: '1',
  FITBIT_ACCESS_CONTACT: 'access@example.test',
});
