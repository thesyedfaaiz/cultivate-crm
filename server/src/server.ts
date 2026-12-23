import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './infrastructure/database/mongoose.js';
import { container } from './container.js';
import { migrateWorkTypes } from './shared/migrateWorkTypes.js';
import { migrateDesignRoles } from './shared/migrateDesignRoles.js';
import { migrateDesignDocumentsToDrawings } from './shared/migrateDesignDocuments.js';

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
  const designDocMigration = await migrateDesignDocumentsToDrawings();
  if (designDocMigration.created > 0 || designDocMigration.archivedDocuments > 0) {
    console.log('[migrate] design documents → design module', designDocMigration);
  }
  await container.accessService.syncSystemGrants();
  // Upsert client + staff message templates for existing orgs (no full reseed).
  {
    const { OrganizationModel } = await import(
      './modules/organization/infrastructure/OrganizationModel.js'
    );
    const orgs = await OrganizationModel.find({}).select('_id').lean();
    for (const org of orgs) {
      await container.communicationService.ensureTemplates(String(org._id));
    }
    if (orgs.length) {
      console.log(`Message templates ensured for ${orgs.length} organization(s)`);
    }
  }
  const app = createApp();

  app.listen(env.PORT, () => {
    console.log(`Cultivate CRM API listening on http://localhost:${env.PORT}`);
    container.paymentReminderWorker.start();
    container.warrantyRenewalWorker.start();
    container.projectRiskAlertWorker.start();
    container.clientBirthdayWorker.start();
  });
}

bootstrap().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
