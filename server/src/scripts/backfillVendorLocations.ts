/**
 * Give every vendor with no offices all active offices in its company.
 * One-time companion to vendor location filtering. Does not print the database URI.
 * Usage (from server/): npx tsx src/scripts/backfillVendorLocations.ts [.env]
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { resolve } from 'path';
import { VendorModel } from '../modules/catalog/infrastructure/VendorModel.js';
import { LocationModel } from '../modules/organization/infrastructure/LocationModel.js';

const envFile = process.argv[2] ?? '.env';
loadEnv({ path: resolve(process.cwd(), envFile), override: true });

function safeMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\/\/[^@\s/]+@/g, '//[user]@');
}

async function connectDatabase(uri: string) {
  const options = { serverSelectionTimeoutMS: 30000 };
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      await mongoose.connect(uri, options);
      return;
    } catch (error) {
      await mongoose.disconnect().catch(() => undefined);
      const message = error instanceof Error ? error.message : String(error);
      if (/querySrv|ECONNREFUSED/i.test(message)) dns.setServers(['8.8.8.8', '1.1.1.1']);
      if (attempt === 4) throw error;
      console.log('Retrying the database connection.');
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error(`MONGODB_URI missing in ${envFile}`);
  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  console.log(`Vendor offices from ${envFile}`);
  console.log(`Connecting to database: ${dbName}`);
  await connectDatabase(uri);

  const organizationIds = await VendorModel.distinct('organizationId', { deletedAt: null });
  let updated = 0;
  for (const organizationId of organizationIds) {
    const offices = await LocationModel.find({
      organizationId,
      deletedAt: null,
      isActive: { $ne: false },
    }).select('_id');
    if (!offices.length) continue;
    const result = await VendorModel.updateMany(
      {
        organizationId,
        deletedAt: null,
        $or: [{ locationIds: { $exists: false } }, { locationIds: { $size: 0 } }],
      },
      { $set: { locationIds: offices.map((office) => office._id) } },
    );
    updated += result.modifiedCount;
  }
  console.log(`Vendors assigned to their offices: ${updated}`);
  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (error) => {
  console.error(safeMessage(error));
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
