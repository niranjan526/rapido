process.env.API_PREFIX = '/api/v1';

import { newDb } from 'pg-mem';
import type { Pool } from 'pg';
import { setDatabasePool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';

export async function initInMemoryTestDb() {
  const mem = newDb({ autoCreateForeignKeyIndices: true });

  // Register PostgreSQL NOW() / CURRENT_DATE compatibility helpers if needed
  const { Pool: MemPool } = mem.adapters.createPg();
  const pool = new MemPool() as unknown as Pool;

  // pg-mem doesn't require FOR UPDATE row locking in single-process tests
  setDatabasePool(pool, { supportsForUpdate: false });
  await runMigrations(pool);
  await seedDatabase(pool);
  return pool;
}
