import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { disconnectPrisma } from './db/prisma.js';
import { initSocketServer } from './realtime/socket.js';

async function bootstrap() {
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.log(
      `Ultra Rapido Driver Backend listening on http://localhost:${env.PORT} (Swagger: /api-docs)`
    );
  });

  const shutdown = async () => {
    httpServer.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start Ultra Rapido Driver Backend:', err);
  process.exit(1);
});
