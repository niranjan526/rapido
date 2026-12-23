import fs from 'node:fs/promises';
import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { disconnectPrisma, getPrisma } from './db/prisma.js';
import { initSocketServer } from './realtime/socket.js';

async function bootstrap() {
  await fs.mkdir(env.UPLOAD_ABSOLUTE_DIR, { recursive: true });

  const prisma = getPrisma();
  await prisma.$connect();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const server = httpServer.listen(env.PORT, () => {
    console.log(
      `Ultra Rapido Unified Backend listening on http://localhost:${env.PORT} (Customer: ${env.API_PREFIX}, Driver: ${env.DRIVER_API_PREFIX}, Admin: ${env.ADMIN_API_PREFIX}, Swagger: /api-docs)`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}; shutting down gracefully...`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch(async (err) => {
  console.error('Failed to start Ultra Rapido Unified Backend:', err);
  await disconnectPrisma();
  process.exit(1);
});
