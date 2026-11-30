/** Creates or updates the database tables. Run after setting DATABASE_URL:  npm run db:migrate */
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getDb } from '../lib/db';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url || url.includes('USER:PASSWORD')) throw new Error('Paste your Neon connection string into DATABASE_URL in .env first.');
  if (url.startsWith('pglite:')) await getDb(); // PGlite migrates on connect
  else {
    const pool = new Pool({ connectionString: url, max: 1 });
    await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
    await pool.end();
  }
  console.log('Database is up to date.');
  process.exit(0);
}

main().catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });
