import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENV_KEYS } from './env';

// A variable the app reads but the VM's compose does not pass is silently off in production.
// These tests keep src/server/env.ts, deploy/compose.yaml, deploy/env.example and .env.example in step.

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

/** Read by the app, deliberately never passed on the VM. */
const NOT_ON_VM: Record<string, string> = {
  TEST_DATABASE_URL: 'tests only',
  GIT_SHA: 'baked into the image by the build',
  BACKUP_AGE_RECIPIENT: 'backup container only (listed in the schema, unused by the app)',
  ENABLE_DEV_OUTBOX: 'dev and e2e only; refused on https',
  GOOGLE_OAUTH_URL: 'the fake Google only; refused on https',
  GOOGLE_TOKEN_URL: 'the fake Google only; refused on https',
  GOOGLE_HEALTH_API_URL: 'the fake Google only; refused on https',
  DISABLE_JOBS: 'tests and e2e only',
};

/** The keys under `environment:` of one compose service. */
function serviceEnv(compose: string, service: string): string[] {
  const lines = compose.split('\n');
  const start = lines.findIndex((l) => l === `  ${service}:`);
  if (start < 0) throw new Error(`service ${service} not in compose.yaml`);
  const keys: string[] = [];
  let inEnv = false;
  for (const line of lines.slice(start + 1)) {
    if (/^ {2}\S/.test(line) || /^\S/.test(line)) break; // next service or top-level key
    if (/^ {4}environment:\s*$/.test(line)) {
      inEnv = true;
      continue;
    }
    if (inEnv) {
      const m = /^ {6}([A-Z0-9_]+):/.exec(line);
      if (m) keys.push(m[1]);
      else if (/^ {4}\S/.test(line)) inEnv = false;
    }
  }
  return keys;
}

/** `KEY=` lines of an env example file. */
function exampleKeys(text: string): string[] {
  return [...text.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);
}

describe('deploy env', () => {
  const compose = read('deploy/compose.yaml');
  const appEnv = serviceEnv(compose, 'trackr-app');
  const vmExample = exampleKeys(read('deploy/env.example'));
  const devExample = exampleKeys(read('.env.example'));

  it('passes every variable the app reads to trackr-app, except the named dev/test ones', () => {
    const expected = ENV_KEYS.filter((k) => !(k in NOT_ON_VM)).sort();
    expect(appEnv.slice().sort()).toEqual(expected);
  });

  it('never passes a dev/test-only variable to trackr-app', () => {
    expect(appEnv.filter((k) => k in NOT_ON_VM)).toEqual([]);
  });

  it('lists every variable compose reads in deploy/env.example', () => {
    const used = [...compose.matchAll(/\$\{([A-Z0-9_]+)/g)].map((m) => m[1]);
    const missing = [...new Set(used)].filter((k) => !vmExample.includes(k));
    expect(missing).toEqual([]);
  });

  it('lists every variable the app reads in .env.example', () => {
    expect(ENV_KEYS.filter((k) => !devExample.includes(k))).toEqual([]);
  });
});
