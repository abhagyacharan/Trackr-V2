import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../env';
import * as schema from './schema';

type Db = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __trackrDb?: Db };

function create(): Db {
  const client = postgres(env.DATABASE_URL, { max: 10, connect_timeout: 5 });
  return drizzle(client, { schema });
}

// Lazy: importing this module opens nothing and reads no env, so `next build` needs no DB.
export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    const real = (globalForDb.__trackrDb ??= create());
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
