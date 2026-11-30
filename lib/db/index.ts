import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
/** A database handle or an open transaction. Services accept either. */
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0] | DB;

const g = globalThis as unknown as { __smDb?: DB; __smDbPromise?: Promise<DB> };

/**
 * DATABASE_URL decides the driver:
 *   postgresql://…  → Neon (or any Postgres) through node-postgres
 *   pglite:<dir>    → an on-disk PGlite database, for local development and end-to-end tests
 */
async function connect(url: string): Promise<DB> {
  if (url.startsWith('pglite:')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const dir = url.slice('pglite:'.length) || undefined;
    if (dir) (await import('node:fs')).mkdirSync(dir, { recursive: true });
    const client = new PGlite(dir);
    const db = drizzle(client, { schema }) as unknown as DB;
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    await migrate(db as never, { migrationsFolder: `${process.cwd()}/drizzle` });
    return db;
  }
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pool = new Pool({ connectionString: url, max: 5 });
  return drizzle(pool, { schema }) as unknown as DB;
}

export async function getDb(): Promise<DB> {
  if (g.__smDb) return g.__smDb;
  const url = process.env.DATABASE_URL;
  if (!url || url.includes('USER:PASSWORD')) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and paste your Neon connection string.');
  // A failed connection is not cached, so the next request tries again.
  g.__smDbPromise ??= connect(url).then((db) => (g.__smDb = db), (e) => { g.__smDbPromise = undefined; throw e; });
  return g.__smDbPromise;
}

/** Tests plug in their own database. */
export function setDb(db: DB | undefined) {
  g.__smDb = db;
  g.__smDbPromise = undefined;
}

export { schema };
