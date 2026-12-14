import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { loadLocalEnv, requireTestDatabaseUrl } from './load-env';

/** Creates the test database named in TEST_DATABASE_URL if it is missing, then migrates it. */
export default async function setup(): Promise<void> {
  loadLocalEnv();
  const url = requireTestDatabaseUrl();

  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!/^[a-z0-9_]+$/.test(name)) {
    throw new Error(`TEST_DATABASE_URL database name must be [a-z0-9_]+, got "${name}"`);
  }

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const found = await adminSql`select 1 from pg_database where datname = ${name}`;
    if (found.length === 0) {
      try {
        await adminSql.unsafe(`create database "${name}"`);
      } catch (err) {
        // Another run created it at the same time.
        if ((err as { code?: string }).code !== '42P04') throw err;
      }
    }
  } finally {
    await adminSql.end();
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: 'drizzle' });
  } finally {
    await sql.end();
  }
}
