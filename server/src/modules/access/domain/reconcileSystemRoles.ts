import { RoleModel } from '../infrastructure/RoleModel.js';
import { SYSTEM_ROLE_DEFINITIONS, type SystemRoleDefinition } from './permissionRegistry.js';

function grantsMatch(
  current: Array<{ permissionKey?: string; scope?: string }>,
  definition: SystemRoleDefinition,
) {
  if (current.length !== definition.permissions.length) return false;
  const have = new Map(current.map((item) => [item.permissionKey, item.scope]));
  return definition.permissions.every((item) => have.get(item.key) === item.scope);
}

/**
 * Rewrites every system role to SYSTEM_ROLE_DEFINITIONS.
 * Adds missing roles, restores a soft-deleted system role, and removes grants
 * that are no longer in the seed. Custom roles are left alone.
 */
export async function reconcileSystemRoles() {
  const organizationIds = await RoleModel.distinct('organizationId', {});
  let created = 0;
  let updated = 0;

  for (const organizationId of organizationIds) {
    for (const definition of SYSTEM_ROLE_DEFINITIONS) {
      const permissions = definition.permissions.map((item) => ({
        permissionKey: item.key,
        scope: item.scope,
      }));
      const existing = await RoleModel.findOne({ organizationId, systemKey: definition.key });
      if (!existing) {
        await RoleModel.create({
          organizationId,
          name: definition.name,
          key: definition.key,
          description: definition.description,
          isSystem: true,
          isLocked: definition.isLocked,
          systemKey: definition.key,
          permissions,
        });
        created += 1;
        continue;
      }

      const changed =
        existing.deletedAt != null ||
        existing.name !== definition.name ||
        existing.description !== definition.description ||
        existing.isLocked !== definition.isLocked ||
        existing.isSystem !== true ||
        !grantsMatch(existing.permissions, definition);
      if (!changed) continue;

      await RoleModel.updateOne(
        { _id: existing._id },
        {
          $set: {
            name: definition.name,
            description: definition.description,
            isSystem: true,
            isLocked: definition.isLocked,
            permissions,
          },
          $unset: { deletedAt: 1 },
        },
      );
      updated += 1;
    }
  }

  return { organizations: organizationIds.length, created, updated };
}
