/**
 * Backfills contractId / projectId on design rows so contract and project tabs match.
 *
 * Usage (from server/):
 *   npx tsx src/scripts/runSyncDrawingLinks.ts
 *   npx tsx src/scripts/runSyncDrawingLinks.ts .env.prod
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { resolve } from 'path';
import { syncDrawingContractProjectLinks } from '../shared/syncDrawingLinks.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const envFile = process.argv[2] ?? '.env';
loadEnv({ path: resolve(process.cwd(), envFile), override: true });

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(`MONGODB_URI missing in ${envFile}`);
  }

  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  console.log(`Connecting to database: ${dbName} (${envFile})`);
  await mongoose.connect(uri);

  const stats = await syncDrawingContractProjectLinks();
  console.log('Sync complete:', stats);

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});