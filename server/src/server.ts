import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './infrastructure/database/mongoose.js';
import { container } from './container.js';
import { migrateWorkTypes } from './shared/migrateWorkTypes.js';
import { migrateDesignRoles } from './shared/migrateDesignRoles.js';

async function connectUntilReady() {
  for (;;) {
    try {
      await connectDatabase();
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown database error';
      console.error(`Failed to connect to MongoDB: ${message}`);
      await disconnectDatabase().catch(() => undefined);
      if (env.NODE_ENV !== 'development') throw error;
      console.error('Retrying in 5 seconds...');
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function bootstrap() {
  await connectUntilReady();
  await migrateWorkTypes();
  await migrateDesignRoles();
  await container.accessService.syncSystemGrants();
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`Cultivate CRM API listening on http://localhost:${env.PORT}`);
    container.paymentReminderWorker.start();
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
