import type { Pool } from 'pg';
import { createApp } from './app.js';
import { closeDatabasePool, setDatabasePool } from './config/db.js';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

function isConnectionUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; errors?: unknown[] };
  if (
    err.code === 'ECONNREFUSED' ||
    err.code === 'ENOTFOUND' ||
    err.code === 'EAI_AGAIN'
  ) {
    return true;
  }
  if (Array.isArray(err.errors)) {
    return err.errors.some((nested) => isConnectionUnavailable(nested));
  }
  return typeof err.message === 'string' && /ECONNREFUSED|ENOTFOUND/i.test(err.message);
}

async function initDevInMemoryDatabase() {
  const pgMemModule = 'pg-mem';
  const { newDb } = (await import(pgMemModule)) as {
    newDb: (opts?: { autoCreateForeignKeyIndices?: boolean }) => {
      adapters: { createPg: () => { Pool: new () => unknown } };
    };
  };
  const mem = newDb({ autoCreateForeignKeyIndices: true });
  const { Pool: MemPool } = mem.adapters.createPg();
  const pool = new MemPool() as unknown as Pool;
  setDatabasePool(pool, { supportsForUpdate: false });
}

async function bootstrap() {
  if (process.env.USE_IN_MEMORY_DB === 'true' && env.NODE_ENV !== 'production') {
    await initDevInMemoryDatabase();
    await runMigrations();
    await seedDatabase();
  } else {
    try {
      await runMigrations();
      if (env.NODE_ENV === 'development') {
        await seedDatabase();
      }
    } catch (error) {
      if (env.NODE_ENV === 'development' && isConnectionUnavailable(error)) {
        console.warn(
          '[dev-db] PostgreSQL is unreachable at DATABASE_URL; falling back to in-memory pg-mem SQL database for local development.'
        );
        await closeDatabasePool().catch(() => undefined);
        await initDevInMemoryDatabase();
        await runMigrations();
        await seedDatabase();
      } else {
        throw error;
      }
    }
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`Ultra Rapido Backend listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDatabasePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start Ultra Rapido backend:', err);
  process.exit(1);
});
