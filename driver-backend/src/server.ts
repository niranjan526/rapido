import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { disconnectPrisma } from './db/prisma.js';
import { initSocketServer } from './realtime/socket.js';

async function bootstrap() {
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.PORT, '0.0.0.0', () => {
    console.log(
      `Ultra Rapido Driver Backend listening on http://0.0.0.0:${env.PORT} (Swagger: /api-docs)`
    );
  });

  const shutdown = async () => {
    httpServer.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection in Driver Backend:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception in Driver Backend:', err);
    void shutdown();
  });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start Ultra Rapido Driver Backend:', err);
  process.exit(1);
});
