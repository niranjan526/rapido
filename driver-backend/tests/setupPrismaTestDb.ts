import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { PrismaClient } from '@prisma/client';
import { seedDriverDatabase } from '../prisma/seed.js';
import { setPrismaClient } from '../src/db/prisma.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface TestDbHandle {
  prisma: PrismaClient;
  stop: () => Promise<void>;
}

export async function startPrismaTestDatabase(port = 54341): Promise<TestDbHandle> {
  const db = new PGlite();
  await db.waitReady;

  const migrationsRoot = path.resolve(__dirname, '../prisma/migrations');
  const migrationDirs = fs
    .readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const dir of migrationDirs) {
    const migrationPath = path.join(migrationsRoot, dir, 'migration.sql');
    if (fs.existsSync(migrationPath)) {
      const rawSql = fs.readFileSync(migrationPath, 'utf8').replace(/^\uFEFF/, '');
      await db.exec(rawSql);
    }
  }

  const socketServer = new PGLiteSocketServer({
    db,
    port,
    host: '127.0.0.1',
    maxConnections: 10,
  });
  await socketServer.start();

  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=5`;
  const prisma = new PrismaClient({
    datasources: { db: { url } },
  });
  await prisma.$connect();

  setPrismaClient(prisma);
  await seedDriverDatabase(prisma);

  return {
    prisma,
    stop: async () => {
      await prisma.$disconnect();
      await socketServer.stop();
      await db.close();
    },
  };
}
