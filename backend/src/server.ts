import { createApp } from './app.js';
import { closeDatabasePool } from './config/db.js';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';

async function bootstrap() {
  await runMigrations();
  if (env.NODE_ENV === 'development') {
    await seedDatabase();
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
