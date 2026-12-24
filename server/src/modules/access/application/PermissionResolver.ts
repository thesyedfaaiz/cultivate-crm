import { Types } from 'mongoose';
import {
  mergePermissionScopes,
  type PermissionDefinition,
  PERMISSION_REGISTRY,
} from '../domain/permissionRegistry.js';
import { MembershipModel } from '../infrastructure/MembershipModel.js';
import { RoleModel } from '../infrastructure/RoleModel.js';
import { UserModel } from '../../identity/infrastructure/UserModel.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import type { EffectivePermission, PermissionScope } from '../../../shared/domain/types.js';
import { AppError } from '../../../shared/errors/AppError.js';

export interface TenantContext {
  userId: string;
  organizationId: string;
  membershipId: string;
  memberKind: 'staff' | 'client';
  clientId?: string;
  isOwner: boolean;
  roleIds: string[];
  locationIds: string[];
  permissions: Map<string, EffectivePermission>;
}

export class PermissionResolver {
  async buildTenantContext(userId: string, organizationId: string): Promise<TenantContext> {
    if (!Types.ObjectId.isValid(organizationId)) throw AppError.badRequest('Invalid organization');
    if (!Types.ObjectId.isValid(userId)) throw AppError.unauthorized('Invalid session');
    const [user, organization, membership] = await Promise.all([
      UserModel.findOne({ _id: userId, status: 'active' }).select('_id').lean(),
      OrganizationModel.exists({ _id: organizationId, status: 'active' }),
      MembershipModel.findOne({ userId, organizationId, status: 'active' }).lean(),
    ]);
    if (!user) throw AppError.unauthorized('Account is disabled');
    if (!organization) throw AppError.forbidden('Organization is unavailable');

    if (!membership) {
      throw AppError.forbidden('No active membership for this organization');
    }

    const roles = await RoleModel.find({
      _id: { $in: membership.roleIds },
      organizationId,
      deletedAt: null,
    }).lean();

    const memberKind = membership.memberKind === 'client' ? 'client' : 'staff';
    if (memberKind === 'client' && (!membership.clientId || membership.isOwner || membership.locationIds.length || roles.length !== 1 || !roles.some((role) => role.systemKey === 'client'))) {
      throw AppError.forbidden('Client portal membership is invalid');
    }
    if (memberKind === 'staff' && roles.some((role) => role.systemKey === 'client')) {
      throw AppError.forbidden('Staff membership cannot use the client role');
    }
    if (memberKind === 'client' && !(await ClientModel.exists({ _id: membership.clientId, organizationId, deletedAt: null }))) {
      throw AppError.forbidden('Client account is unavailable');
    }

    const permissions = new Map<string, EffectivePermission>();

    for (const role of roles) {
      for (const grant of role.permissions ?? []) {
        const existing = permissions.get(grant.permissionKey);
        if (!existing) {
          permissions.set(grant.permissionKey, {
            permissionKey: grant.permissionKey,
            scope: grant.scope as PermissionScope,
            roleIds: [String(role._id)],
            locationIds: (membership.locationIds ?? []).map(String),
          });
        } else {
          existing.scope = mergePermissionScopes(existing.scope, grant.scope as PermissionScope);
          if (!existing.roleIds.includes(String(role._id))) {
            existing.roleIds.push(String(role._id));
          }
        }
      }
    }

    return {
      userId,
      organizationId,
      membershipId: String(membership._id),
      memberKind,
      clientId: memberKind === 'client' ? String(membership.clientId) : undefined,
      isOwner: Boolean(membership.isOwner),
      roleIds: membership.roleIds.map(String),
      locationIds: (membership.locationIds ?? []).map(String),
      permissions,
    };
  }

  hasPermission(ctx: TenantContext, permissionKey: string): boolean {
    return ctx.permissions.has(permissionKey);
  }

  requirePermission(ctx: TenantContext, permissionKey: string) {
    if (!this.hasPermission(ctx, permissionKey)) {
      throw AppError.forbidden(`Missing permission: ${permissionKey}`);
    }
  }

  requirePortalActor(ctx: TenantContext): string {
    if (ctx.memberKind !== 'client' || !ctx.clientId || !ctx.permissions.has('portal.access')) {
      throw AppError.forbidden('Client portal access required');
    }
    return ctx.clientId;
  }

  assertClientOwnsResource(ctx: TenantContext, resourceClientId: string) {
    const clientId = this.requirePortalActor(ctx);
    if (clientId !== resourceClientId) throw AppError.forbidden('Outside your client account');
  }

  /**
   * Enforces location scope when the grant is location-scoped.
   * Organization scope bypasses location checks.
   */
  assertResourceAccess(
    ctx: TenantContext,
    permissionKey: string,
    options?: {
      locationId?: string;
      locationIds?: string[];
      assignedUserIds?: string[];
      ownerUserId?: string;
    },
  ) {
    const grant = ctx.permissions.get(permissionKey);
    if (!grant) {
      throw AppError.forbidden(`Missing permission: ${permissionKey}`);
    }

    if (grant.scope === 'organization') {
      return;
    }

    if (grant.scope === 'location') {
      const locationIds = [
        ...(options?.locationId ? [options.locationId] : []),
        ...(options?.locationIds ?? []),
      ];
      if (locationIds.length === 0) {
        throw AppError.forbidden('Location context required');
      }
      if (ctx.locationIds.length === 0) {
        return;
      }
      if (!locationIds.some((id) => ctx.locationIds.includes(id))) {
        throw AppError.forbidden('Outside assigned locations');
      }
      return;
    }

    if (grant.scope === 'assigned') {
      const assigned = options?.assignedUserIds ?? [];
      if (!assigned.includes(ctx.userId)) {
        throw AppError.forbidden('Not assigned to this resource');
      }
      return;
    }

    if (grant.scope === 'own') {
      if (options?.ownerUserId !== ctx.userId) {
        throw AppError.forbidden('You can only access your own records');
      }
    }
  }

  listRegistry(): PermissionDefinition[] {
    return PERMISSION_REGISTRY;
  }

  toSerializablePermissions(ctx: TenantContext) {
    return Array.from(ctx.permissions.values()).map((item) => ({
      permissionKey: item.permissionKey,
      scope: item.scope,
      roleIds: item.roleIds,
      locationIds: item.locationIds,
    }));
  }

  canGrantPermissions(actor: TenantContext, requestedKeys: string[]) {
    if (actor.isOwner) {
      return true;
    }
    return requestedKeys.every((key) => actor.permissions.has(key));
  }

  async countOwners(organizationId: string) {
    return MembershipModel.countDocuments({
      organizationId: new Types.ObjectId(organizationId),
      isOwner: true,
      status: 'active',
    });
  }
}
