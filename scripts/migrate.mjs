// Production migrations: runs the SQL files in ./drizzle with drizzle-orm's migrator
// (drizzle-kit is a dev dependency and is not in the image).
// Exit 0 on success or when there is nothing to run; non-zero on any failure.
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const migrationsFolder = resolve(process.cwd(), 'drizzle');
const hasMigrations =
  existsSync(resolve(migrationsFolder, 'meta', '_journal.json')) ||
  (existsSync(migrationsFolder) && readdirSync(migrationsFolder).some((f) => f.endsWith('.sql')));

if (!hasMigrations) {
  console.log('migrate: no migrations');
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('migrate: DATABASE_URL is not set');
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder });
  console.log('migrate: done');
} catch (err) {
  console.error('migrate: failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
