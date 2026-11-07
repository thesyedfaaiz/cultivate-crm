import { PERMISSION_REGISTRY, SYSTEM_ROLE_DEFINITIONS } from '../modules/access/domain/permissionRegistry.js';

/**
 * Permissions and system roles are seeded per-organization at signup.
 * This script prints the canonical registry for documentation / review.
 */
function main() {
  console.log(`Permissions: ${PERMISSION_REGISTRY.length}`);
  for (const permission of PERMISSION_REGISTRY) {
    console.log(`- ${permission.key} [${permission.module}] ${permission.description}`);
  }
  console.log(`\nSystem roles: ${SYSTEM_ROLE_DEFINITIONS.length}`);
  for (const role of SYSTEM_ROLE_DEFINITIONS) {
    console.log(`- ${role.key}: ${role.permissions.length} permissions (locked=${role.isLocked})`);
  }
}

main();
