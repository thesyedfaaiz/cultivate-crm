/**
 * Rewrite system roles to the seed in SYSTEM_ROLE_DEFINITIONS.
 * Usage (from server/): npx tsx src/scripts/syncSystemRoles.ts [.env]
 * Never prints the database URI.
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { resolve } from 'path';
import { reconcileSystemRoles } from '../modules/access/domain/reconcileSystemRoles.js';
import { SYSTEM_ROLE_DEFINITIONS } from '../modules/access/domain/permissionRegistry.js';
import { RoleModel } from '../modules/access/infrastructure/RoleModel.js';

const envFile = process.argv[2] ?? '.env';
loadEnv({ path: resolve(process.cwd(), envFile), override: true });

async function connectDatabase(uri: string) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 30000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/querySrv|ECONNREFUSED/i.test(message)) throw error;
    await mongoose.disconnect().catch(() => undefined);
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    console.log('Retrying the database lookup.');
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 30000 });
  }
}

function safeMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\/\/[^@\s/]+@/g, '//[user]@');
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error(`MONGODB_URI missing in ${envFile}`);

  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  console.log(`Role seed from ${envFile}`);
  console.log(`Connecting to database: ${dbName}`);
  await connectDatabase(uri);

  const result = await reconcileSystemRoles();
  console.log(
    `Organizations: ${result.organizations}. Roles created: ${result.created}. Roles updated: ${result.updated}.`,
  );

  const roles = await RoleModel.find({
    systemKey: { $in: SYSTEM_ROLE_DEFINITIONS.map((item) => item.key) },
    deletedAt: null,
  })
    .select('name systemKey permissions')
    .lean();
  const counts = new Map<string, number>();
  for (const role of roles) {
    const key = role.systemKey ?? role.name;
    counts.set(key, role.permissions?.length ?? 0);
  }
  for (const definition of SYSTEM_ROLE_DEFINITIONS) {
    const count = counts.get(definition.key);
    console.log(
      `  ${definition.key}: ${count == null ? 'missing' : `${count} grants`} (seed ${definition.permissions.length})`,
    );
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (error) => {
  console.error(safeMessage(error));
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
