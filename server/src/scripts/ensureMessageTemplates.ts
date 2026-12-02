/**
 * Upsert client + staff message templates for every organization.
 * Usage (from server/): npx tsx src/scripts/ensureMessageTemplates.ts [.env.prod]
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { resolve } from 'path';
import { ConsoleNotificationAdapter } from '../infrastructure/notifications/NotificationPort.js';
import { PermissionResolver } from '../modules/access/application/PermissionResolver.js';
import { AuditService } from '../modules/audit/application/AuditService.js';
import { CommunicationService } from '../modules/communications/application/CommunicationService.js';
import { MessageTemplateModel } from '../modules/communications/infrastructure/MessageTemplateModel.js';
import { OrganizationModel } from '../modules/organization/infrastructure/OrganizationModel.js';

// Some Windows networks refuse local SRV lookups for mongodb+srv.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const envFile = process.argv[2] ?? '.env.prod';
loadEnv({ path: resolve(process.cwd(), envFile), override: true });

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(`MONGODB_URI missing in ${envFile}`);
  }

  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  console.log(`Connecting to database: ${dbName} (env ${envFile})`);
  await mongoose.connect(uri);

  const communications = new CommunicationService(
    new PermissionResolver(),
    new AuditService(),
    new ConsoleNotificationAdapter(),
  );

  const orgs = await OrganizationModel.find({}).select('_id name status').lean();
  console.log(`Organizations: ${orgs.length}`);

  for (const org of orgs) {
    await communications.ensureTemplates(String(org._id));
    const rows = await MessageTemplateModel.find({ organizationId: org._id })
      .select('key audience enabled sms email')
      .lean();
    const staff = rows.filter((row) => row.audience === 'staff').length;
    const client = rows.filter((row) => row.audience !== 'staff').length;
    console.log(
      `- ${org.name || org._id}: templates=${rows.length} (client=${client}, staff=${staff})`,
    );
  }

  await mongoose.disconnect();
  console.log('Done. No full reseed required — templates upserted in place.');
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
