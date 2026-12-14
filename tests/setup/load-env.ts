import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Integration tests read TEST_DATABASE_URL (and the auth variables) from the shell or, locally,
 * from .env.local. Values already in the environment win (CI sets them directly).
 */
export function loadLocalEnv(): void {
  const file = resolve(process.cwd(), '.env.local');
  if (!existsSync(file)) return;
  const before = { ...process.env };
  process.loadEnvFile(file);
  for (const [k, v] of Object.entries(before)) if (v !== undefined) process.env[k] = v;
}

export function requireTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Integration tests need their own Postgres database ' +
        '(e.g. postgres://trackr:trackr@127.0.0.1:5434/trackr_test): set it in the shell or in .env.local.',
    );
  }
  if (process.env.DATABASE_URL && url === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL must not be the same database as DATABASE_URL.');
  }
  return url;
}
