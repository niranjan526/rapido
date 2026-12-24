import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { runSeed } from '../prisma/seed.js';
import { resetPrismaInstanceForTest } from '../src/db/prisma.js';

function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 54329;
      srv.close(() => resolve(port));
    });
  });
}

export interface UnifiedTestDbHandle {
  pg: PGlite;
  socketServer: PGLiteSocketServer;
  prisma: PrismaClient;
  close: () => Promise<void>;
  stop: () => Promise<void>;
}

export type TestDbHandle = UnifiedTestDbHandle;

export async function createUnifiedTestDb(preferredPort?: number): Promise<UnifiedTestDbHandle> {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET ??= 'test-unified-access-secret-minimum-32-chars';
  process.env.JWT_REFRESH_SECRET ??= 'test-unified-refresh-secret-minimum-32-chars';
  process.env.OAUTH_ALLOW_UNVERIFIED_DEV_TOKENS = 'true';

  const pg = new PGlite();
  await pg.waitReady;

  const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });
  const migrationDirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const dirName of migrationDirs) {
    const migrationPath = path.join(migrationsDir, dirName, 'migration.sql');
    const migrationSql = await fs.readFile(migrationPath, 'utf8');
    await pg.exec(migrationSql);
  }

  const port = preferredPort ?? (await getAvailablePort());
  const socketServer = new PGLiteSocketServer({
    db: pg,
    host: '127.0.0.1',
    port,
  });
  await socketServer.start();

  const dbUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=1`;
  process.env.DATABASE_URL = dbUrl;

  const prisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });
  await prisma.$connect();
  resetPrismaInstanceForTest(prisma);

  await runSeed(prisma);

  const closeFn = async () => {
    await prisma.$disconnect();
    await socketServer.stop();
    await pg.close();
  };

  return {
    pg,
    socketServer,
    prisma,
    close: closeFn,
    stop: closeFn,
  };
}

export async function startPrismaTestDatabase(preferredPort?: number): Promise<TestDbHandle> {
  return createUnifiedTestDb(preferredPort);
}
