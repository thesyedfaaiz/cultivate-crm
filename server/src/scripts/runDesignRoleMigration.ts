/**
 * One-shot: migrate Architect → Design Manager and sync system grants.
 * Usage (from server/): npx tsx src/scripts/runDesignRoleMigration.ts [.env.prod]
 */
import { config as loadEnv } from 'dotenv';
import dns from 'dns';
import mongoose from 'mongoose';
import { resolve } from 'path';
import { migrateDesignRoles } from '../shared/migrateDesignRoles.js';
import { SYSTEM_ROLE_DEFINITIONS } from '../modules/access/domain/permissionRegistry.js';
import { RoleModel } from '../modules/access/infrastructure/RoleModel.js';

// Some Windows networks refuse local SRV lookups for mongodb+srv.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const envFile = process.argv[2] ?? '.env.prod';
loadEnv({ path: resolve(process.cwd(), envFile), override: true });

async function syncSystemGrants() {
  let updated = 0;
  for (const definition of SYSTEM_ROLE_DEFINITIONS) {
    const roles = await RoleModel.find({ systemKey: definition.key, deletedAt: null });
    for (const role of roles) {
      const have = new Set(role.permissions.map((item) => item.permissionKey));
      const missing = definition.permissions.filter((item) => !have.has(item.key));
      if (!missing.length) continue;
      role.permissions.push(
        ...missing.map((item) => ({ permissionKey: item.key, scope: item.scope })),
      );
      await role.save();
      updated += 1;
    }
  }
  return updated;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(`MONGODB_URI missing in ${envFile}`);
  }

  // Never log credentials — only the db name from the path.
  const dbName = uri.split('/').pop()?.split('?')[0] ?? '(unknown)';
  console.log(`Connecting to database: ${dbName}`);
  await mongoose.connect(uri);

  const beforeArchitect = await RoleModel.collection.countDocuments({
    systemKey: 'architect',
    deletedAt: null,
  });
  const beforeManager = await RoleModel.collection.countDocuments({
    systemKey: 'design_manager',
    deletedAt: null,
  });
  console.log(`Before: architect=${beforeArchitect}, design_manager=${beforeManager}`);

  await migrateDesignRoles();
  const grantsUpdated = await syncSystemGrants();

  const afterArchitect = await RoleModel.collection.countDocuments({
    systemKey: 'architect',
    deletedAt: null,
  });
  const afterManager = await RoleModel.collection.countDocuments({
    systemKey: 'design_manager',
    deletedAt: null,
  });
  const managers = await RoleModel.collection
    .find({ systemKey: 'design_manager', deletedAt: null })
    .project({ name: 1, key: 1, organizationId: 1, permissions: 1 })
    .toArray();

  console.log(`After: architect=${afterArchitect}, design_manager=${afterManager}`);
  console.log(`System roles updated with new grants: ${grantsUpdated}`);
  for (const role of managers) {
    const permCount = Array.isArray(role.permissions) ? role.permissions.length : 0;
    console.log(`  - ${role.name} (${role.key}) perms=${permCount}`);
  }

  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
