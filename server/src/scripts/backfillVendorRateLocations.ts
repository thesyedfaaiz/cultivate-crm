/**
 * Copy each vendor material rate that has no branch onto every branch that vendor serves.
 * Rates already tied to a branch are left as they are. A rate for a branch the vendor no longer
 * serves is removed. Does not print the database URI.
 * Usage (from server/):
 *   npx tsx src/scripts/backfillVendorRateLocations.ts
 *   npx tsx src/scripts/backfillVendorRateLocations.ts .env.prod --confirm-prod
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { basename, resolve } from 'path';
import { VendorModel } from '../modules/catalog/infrastructure/VendorModel.js';

const envArg = process.argv.find((arg) => {
  const name = basename(arg);
  return name === '.env' || name.startsWith('.env.');
}) ?? '.env';
const envFile = basename(envArg);
const confirmProd = process.argv.includes('--confirm-prod');
loadEnv({ path: resolve(process.cwd(), envArg), override: true });

function errorText(error: unknown): string {
  if (!error) return '';
  if (error instanceof Error) {
    const cause = errorText('cause' in error ? error.cause : undefined);
    return `${error.message} ${cause}`;
  }
  return String(error);
}

function safeMessage(error: unknown) {
  return errorText(error).replace(/\/\/[^@\s/]+@/g, '//[user]@');
}

async function connectDatabase(uri: string) {
  const options = { serverSelectionTimeoutMS: 20000 };
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      await mongoose.connect(uri, options);
      return;
    } catch (error) {
      await mongoose.disconnect().catch(() => undefined);
      const message = errorText(error);
      if (/querySrv|ECONNREFUSED|ENOTFOUND/i.test(message)) dns.setServers(['8.8.8.8', '1.1.1.1']);
      if (attempt === 8) throw error;
      const reason = /tlsv1 alert|SSL/i.test(message) ? 'tls' : 'network';
      console.log(`Retrying the database connection (${reason}, attempt ${attempt}).`);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 3000));
    }
  }
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error(`MONGODB_URI missing in ${envFile}`);
  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  if (envFile === '.env') {
    if (confirmProd) throw new Error('Do not pass --confirm-prod with the local env file.');
    if (dbName !== 'cultivate-crm-local') {
      throw new Error(`Refusing to backfill ${dbName}. The local env file only runs on cultivate-crm-local.`);
    }
  } else if (!(envFile === '.env.prod' && confirmProd && dbName === 'cultivate-crm-prod')) {
    throw new Error(
      'Refusing to backfill. Production needs .env.prod, --confirm-prod, and the cultivate-crm-prod database together.',
    );
  }
  console.log(`Vendor rates by branch from ${envFile}`);
  console.log(`Connecting to database: ${dbName}`);
  await connectDatabase(uri);

  const vendors = await VendorModel.find({ deletedAt: null }).lean();
  let vendorsUpdated = 0;
  let ratesBefore = 0;
  let ratesAfter = 0;
  for (const vendor of vendors) {
    const branches = (vendor.locationIds ?? []).map((id) => String(id));
    const materials = vendor.materials ?? [];
    ratesBefore += materials.length;
    if (!branches.length) {
      ratesAfter += materials.length;
      continue;
    }
    const needsCopy = materials.some((item) => !item.locationId);
    const hasOrphan = materials.some(
      (item) => item.locationId && !branches.includes(String(item.locationId)),
    );
    if (!needsCopy && !hasOrphan) {
      ratesAfter += materials.length;
      continue;
    }
    const next: Array<{
      materialId: mongoose.Types.ObjectId;
      locationId: mongoose.Types.ObjectId;
      rate: number;
      stock: number;
      unit: string;
      rateUpdatedAt: Date;
    }> = [];
    for (const item of materials) {
      const kept = item.locationId && branches.includes(String(item.locationId));
      if (kept && item.locationId) {
        next.push({
          materialId: item.materialId,
          locationId: item.locationId,
          rate: item.rate,
          stock: item.stock ?? 0,
          unit: item.unit,
          rateUpdatedAt: item.rateUpdatedAt,
        });
        continue;
      }
      if (item.locationId) continue;
      for (const branch of branches) {
        const already = next.some(
          (row) => String(row.materialId) === String(item.materialId) && String(row.locationId) === branch,
        );
        if (already) continue;
        next.push({
          materialId: item.materialId,
          locationId: new mongoose.Types.ObjectId(branch),
          rate: item.rate,
          stock: item.stock ?? 0,
          unit: item.unit,
          rateUpdatedAt: item.rateUpdatedAt,
        });
      }
    }
    await VendorModel.updateOne({ _id: vendor._id }, { $set: { materials: next } });
    vendorsUpdated += 1;
    ratesAfter += next.length;
  }
  console.log(`Vendors updated: ${vendorsUpdated}`);
  console.log(`Rates before: ${ratesBefore}`);
  console.log(`Rates after: ${ratesAfter}`);
  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (error) => {
  console.error(safeMessage(error));
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
