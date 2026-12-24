import { createHash, randomBytes } from 'crypto';
import { Types } from 'mongoose';
import { z } from 'zod';
import { RoleModel } from '../infrastructure/RoleModel.js';
import { MembershipModel } from '../infrastructure/MembershipModel.js';
import { InviteModel } from '../infrastructure/InviteModel.js';
import { ApprovalLimitModel } from '../infrastructure/ApprovalLimitModel.js';
import { ApprovalRequestModel } from '../infrastructure/ApprovalRequestModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { UserModel } from '../../identity/infrastructure/UserModel.js';
import {
  assertKnownPermissionKeys,
  PERMISSION_REGISTRY,
} from '../domain/permissionRegistry.js';
import { reconcileSystemRoles } from '../domain/reconcileSystemRoles.js';
import { PermissionResolver, type TenantContext } from './PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import type { NotificationPort } from '../../../infrastructure/notifications/NotificationPort.js';
import { emailCtaButton } from '../../../infrastructure/notifications/emailLayout.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { storedPhone } from '../../../shared/phone.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import { env } from '../../../config/env.js';
import type { PermissionScope } from '../../../shared/domain/types.js';

const permissionGrantSchema = z.object({
  permissionKey: z.string().min(1),
  scope: z.enum(['organization', 'location', 'assigned', 'own']),
});

export const createRoleSchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(300).optional(),
  permissions: z.array(permissionGrantSchema).min(1),
});

export const updateRoleSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  description: z.string().max(300).optional(),
  permissions: z.array(permissionGrantSchema).min(1).optional(),
});

export const inviteUserSchema = z.object({
  email: z.string().email(),
  firstName: z.string().max(80).optional(),
  lastName: z.string().max(80).optional(),
  phone: z.string().max(40).optional(),
  roleIds: z.array(z.string()).min(1),
  locationIds: z.array(z.string()).default([]),
});

export const updateMembershipSchema = z.object({
  roleIds: z.array(z.string()).min(1).optional(),
  locationIds: z.array(z.string()).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  title: z.string().max(120).optional(),
});

export const upsertApprovalLimitSchema = z.object({
  roleId: z.string(),
  limitType: z.enum(['quote.discount', 'change_order']),
  maxAmountCents: z.number().int().min(0).nullable().optional(),
  maxPercent: z.number().min(0).max(100).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const decideApprovalSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  decisionNote: z.string().max(500).optional(),
});

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function toKey(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

type ApprovalDecisionHandler = (
  organizationId: string,
  resourceType: string,
  resourceId: string,
  decision: 'approved' | 'rejected',
  actorUserId: string,
) => Promise<unknown>;

export class AccessService {
  private decisionHandler: ApprovalDecisionHandler | null = null;

  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationPort,
  ) {}

  setDecisionHandler(handler: ApprovalDecisionHandler) {
    this.decisionHandler = handler;
  }

  listPermissions() {
    return PERMISSION_REGISTRY.filter((item) => item.key !== 'portal.access');
  }

  async listRoles(organizationId: string) {
    return RoleModel.find({ organizationId, deletedAt: null, systemKey: { $ne: 'client' } }).sort({ createdAt: -1 }).lean();
  }

  async createCustomRole(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'roles.manage');
    const input = createRoleSchema.parse(raw);
    assertKnownPermissionKeys(input.permissions.map((item) => item.permissionKey));
    if (input.permissions.some((item) => item.permissionKey === 'portal.access')) throw AppError.forbidden('Portal access is reserved for client memberships');

    if (!this.permissionResolver.canGrantPermissions(actor, input.permissions.map((p) => p.permissionKey))) {
      throw AppError.forbidden('You can only assign permissions you hold');
    }

    const key = `custom_${toKey(input.name)}_${Date.now().toString(36)}`;
    const role = await RoleModel.create({
      organizationId: actor.organizationId,
      name: input.name.trim(),
      key,
      description: input.description,
      isSystem: false,
      isLocked: false,
      permissions: input.permissions,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'roles.create',
      resourceType: 'role',
      resourceId: String(role._id),
      summary: `Created custom role ${role.name}`,
    });

    return role;
  }

  async updateRole(actor: TenantContext, roleId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'roles.manage');
    const input = updateRoleSchema.parse(raw);
    const role = await RoleModel.findOne({
      _id: roleId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!role) {
      throw AppError.notFound('Role not found');
    }
    if (role.isLocked || role.systemKey === 'owner') {
      throw AppError.forbidden('This system role cannot be modified');
    }
    if (role.systemKey === 'admin' && !actor.isOwner) {
      throw AppError.forbidden('Only an owner can modify the Admin role');
    }

    if (input.permissions) {
      if (input.permissions.some((item) => item.permissionKey === 'portal.access')) throw AppError.forbidden('Portal access is reserved for client memberships');
      assertKnownPermissionKeys(input.permissions.map((item) => item.permissionKey));
      if (
        !this.permissionResolver.canGrantPermissions(
          actor,
          input.permissions.map((item) => item.permissionKey),
        )
      ) {
        throw AppError.forbidden('You can only assign permissions you hold');
      }
      role.set(
        'permissions',
        input.permissions.map((item) => ({
          permissionKey: item.permissionKey,
          scope: item.scope as PermissionScope,
        })),
      );
    }

    if (input.name && !role.isSystem) {
      role.name = input.name.trim();
    }
    if (input.description !== undefined) {
      role.description = input.description;
    }

    await role.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'roles.update',
      resourceType: 'role',
      resourceId: String(role._id),
      summary: `Updated role ${role.name}`,
    });

    return role;
  }

  async deleteRole(actor: TenantContext, roleId: string) {
    this.permissionResolver.requirePermission(actor, 'roles.manage');
    const role = await RoleModel.findOne({
      _id: roleId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!role) {
      throw AppError.notFound('Role not found');
    }
    if (role.isSystem) {
      throw AppError.forbidden('System roles cannot be deleted');
    }

    const inUse = await MembershipModel.countDocuments({
      organizationId: actor.organizationId,
      roleIds: role._id,
      status: { $in: ['active', 'invited'] },
    });
    if (inUse > 0) {
      throw AppError.conflict('Role is still assigned to users');
    }

    role.deletedAt = new Date();
    await role.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'roles.delete',
      resourceType: 'role',
      resourceId: String(role._id),
      summary: `Deleted role ${role.name}`,
    });

    return { deleted: true };
  }

  async listMembers(actor: TenantContext, paging: PageQuery) {
    this.permissionResolver.requirePermission(actor, 'users.view');
    const filter = { organizationId: actor.organizationId, memberKind: { $ne: 'client' } } as const;
    const [page, owners, active] = await Promise.all([
      paginate(
        MembershipModel.find(filter)
          .populate('userId', 'firstName lastName email phone status lastLoginAt')
          .populate('roleIds', 'name key systemKey isSystem')
          .populate('locationIds', 'name code')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      MembershipModel.countDocuments({ ...filter, isOwner: true }),
      MembershipModel.countDocuments({ ...filter, status: { $ne: 'disabled' } }),
    ]);
    return { ...page, counts: { owners, active } };
  }

  async inviteMember(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'users.invite');
    const input = inviteUserSchema.parse(raw);
    const email = input.email.toLowerCase();

    const roles = await RoleModel.find({
      _id: { $in: input.roleIds },
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (roles.length !== input.roleIds.length) {
      throw AppError.badRequest('One or more roles are invalid');
    }
    if (roles.some((role) => role.systemKey === 'client')) throw AppError.forbidden('Use the client portal invite to invite clients');
    if (roles.some((role) => role.systemKey === 'owner') && !actor.isOwner) {
      throw AppError.forbidden('Only an owner can invite another owner');
    }

    if (input.locationIds.length) {
      const locations = await LocationModel.countDocuments({
        _id: { $in: input.locationIds },
        organizationId: actor.organizationId,
        deletedAt: null,
      });
      if (locations !== input.locationIds.length) {
        throw AppError.badRequest('One or more locations are invalid');
      }
    }

    const existingUser = await UserModel.findOne({ email }).lean();
    if (existingUser) {
      const existingMembership = await MembershipModel.findOne({
        organizationId: actor.organizationId,
        userId: existingUser._id,
      });
      if (existingMembership) {
        throw AppError.conflict('User is already a member of this organization');
      }
    }

    await InviteModel.updateMany(
      { organizationId: actor.organizationId, email, status: 'pending' },
      { $set: { status: 'revoked' } },
    );

    const token = randomBytes(32).toString('hex');
    const invite = await InviteModel.create({
      organizationId: actor.organizationId,
      email,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: storedPhone(input.phone),
      roleIds: input.roleIds.map((id) => new Types.ObjectId(id)),
      locationIds: input.locationIds.map((id) => new Types.ObjectId(id)),
      tokenHash: sha256(token),
      status: 'pending',
      invitedByUserId: new Types.ObjectId(actor.userId),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const inviteUrl = `${env.CLIENT_ORIGIN}/accept-invite?token=${token}`;
    const canEmail = this.notifications.canDeliverEmail();
    if (canEmail) {
      await this.notifications.sendEmail({
        to: email,
        subject: `You're invited to ${env.APP_NAME}`,
        heading: "You're invited",
        text: [
          `You have been invited to join a company on ${env.APP_NAME}.`,
          '',
          `Accept your invite: ${inviteUrl}`,
          '',
          'This invite expires in 7 days.',
        ].join('\n'),
        html: [
          `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#152018;">You have been invited to join a company on ${env.APP_NAME}.</p>`,
          emailCtaButton('Accept invite', inviteUrl),
          `<p style="margin:0;font-size:14px;line-height:1.55;color:#6d7669;">This invite expires in 7 days.</p>`,
        ].join(''),
      });
    } else {
      console.info('[invite] email not sent (SMTP not configured)', email, inviteUrl);
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'users.invite',
      resourceType: 'invite',
      resourceId: String(invite._id),
      summary: `Invited ${email}`,
      metadata: { roleIds: input.roleIds, locationIds: input.locationIds },
    });

    return {
      id: String(invite._id),
      email: invite.email,
      phone: invite.phone,
      status: invite.status,
      expiresAt: invite.expiresAt,
      // Show the link whenever mail cannot go out so the invite can still be shared.
      inviteUrl: canEmail && env.NODE_ENV !== 'development' ? undefined : inviteUrl,
    };
  }

  async listInvites(actor: TenantContext, paging: PageQuery) {
    this.permissionResolver.requirePermission(actor, 'users.view');
    const filter = { organizationId: actor.organizationId, memberKind: { $ne: 'client' } } as const;
    const [page, pending] = await Promise.all([
      paginate(
        InviteModel.find(filter)
          .populate('roleIds', 'name key')
          .populate('locationIds', 'name code')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      InviteModel.countDocuments({ ...filter, status: 'pending' }),
    ]);
    return { ...page, counts: { pending } };
  }

  async updateMembership(actor: TenantContext, membershipId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'users.manage');
    const input = updateMembershipSchema.parse(raw);
    const membership = await MembershipModel.findOne({
      _id: membershipId,
      organizationId: actor.organizationId,
    });
    if (!membership) {
      throw AppError.notFound('Membership not found');
    }
    if (membership.memberKind === 'client') throw AppError.forbidden('Manage client access from the client record');

    if (
      input.status === 'disabled' &&
      String(membership.userId) === actor.userId
    ) {
      throw AppError.badRequest('You cannot deactivate your own account');
    }

    if (membership.isOwner && input.status === 'disabled') {
      const owners = await this.permissionResolver.countOwners(actor.organizationId);
      if (owners <= 1) {
        throw AppError.conflict('Cannot disable the last owner');
      }
    }

    if (input.roleIds) {
      const roles = await RoleModel.find({
        _id: { $in: input.roleIds },
        organizationId: actor.organizationId,
        deletedAt: null,
      });
      if (roles.length !== input.roleIds.length) {
        throw AppError.badRequest('One or more roles are invalid');
      }
      if (roles.some((role) => role.systemKey === 'client')) throw AppError.forbidden('Client role cannot be assigned to staff');
      if (roles.some((role) => role.systemKey === 'owner') && !actor.isOwner) {
        throw AppError.forbidden('Only an owner can assign the Owner role');
      }
      const nextIsOwner = roles.some((role) => role.systemKey === 'owner');
      if (membership.isOwner && !nextIsOwner) {
        const owners = await this.permissionResolver.countOwners(actor.organizationId);
        if (owners <= 1) {
          throw AppError.conflict('Cannot remove the last owner');
        }
      }
      membership.roleIds = input.roleIds.map((id) => new Types.ObjectId(id));
      membership.isOwner = nextIsOwner;
    }

    if (input.locationIds) {
      const count = await LocationModel.countDocuments({
        _id: { $in: input.locationIds },
        organizationId: actor.organizationId,
        deletedAt: null,
      });
      if (count !== input.locationIds.length) {
        throw AppError.badRequest('One or more locations are invalid');
      }
      membership.locationIds = input.locationIds.map((id) => new Types.ObjectId(id));
    }

    if (input.status) {
      membership.status = input.status;
      membership.disabledAt = input.status === 'disabled' ? new Date() : undefined;
    }
    if (input.title !== undefined) {
      membership.title = input.title;
    }

    await membership.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'users.update',
      resourceType: 'membership',
      resourceId: String(membership._id),
      summary: 'Updated membership',
      metadata: input as Record<string, unknown>,
    });

    return membership;
  }

  async listApprovalLimits(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'approval_limits.manage');
    return ApprovalLimitModel.find({ organizationId: actor.organizationId })
      .populate('roleId', 'name key systemKey')
      .sort({ createdAt: -1 })
      .lean();
  }

  async upsertApprovalLimit(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'approval_limits.manage');
    const input = upsertApprovalLimitSchema.parse(raw);

    const role = await RoleModel.findOne({
      _id: input.roleId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!role) {
      throw AppError.notFound('Role not found');
    }

    const limit = await ApprovalLimitModel.findOneAndUpdate(
      {
        organizationId: actor.organizationId,
        roleId: input.roleId,
        limitType: input.limitType,
      },
      {
        $set: {
          maxAmountCents: input.maxAmountCents ?? null,
          maxPercent: input.maxPercent ?? null,
          isActive: input.isActive ?? true,
          currency: 'USD',
        },
      },
      { upsert: true, new: true },
    );

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'approval_limits.upsert',
      resourceType: 'approval_limit',
      resourceId: String(limit._id),
      summary: `Updated ${input.limitType} limit for ${role.name}`,
    });

    return limit;
  }

  async listApprovals(
    actor: TenantContext,
    status: string | undefined,
    paging: PageQuery,
    resourceType?: string,
  ) {
    this.permissionResolver.requirePermission(actor, 'approvals.view');
    const filter: Record<string, unknown> = { organizationId: actor.organizationId };
    if (status) {
      filter.status = status;
    }
    if (resourceType) {
      filter.resourceType = resourceType;
    }
    return paginate(
      ApprovalRequestModel.find(filter).sort({ createdAt: -1 }).lean(),
      filter,
      paging,
    );
  }

  async decideApproval(actor: TenantContext, approvalId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'approvals.decide');
    const input = decideApprovalSchema.parse(raw);
    const approval = await ApprovalRequestModel.findOne({
      _id: approvalId,
      organizationId: actor.organizationId,
    });
    if (!approval) {
      throw AppError.notFound('Approval request not found');
    }
    if (approval.status !== 'pending') {
      throw AppError.conflict('Approval request already decided');
    }

    if (this.decisionHandler) {
      await this.decisionHandler(
        actor.organizationId,
        approval.resourceType,
        approval.resourceId,
        input.decision,
        actor.userId,
      );
    }

    approval.status = input.decision;
    approval.decidedByUserId = new Types.ObjectId(actor.userId);
    approval.decidedAt = new Date();
    approval.decisionNote = input.decisionNote;
    await approval.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: `approvals.${input.decision}`,
      resourceType: 'approval_request',
      resourceId: String(approval._id),
      summary: `${input.decision} approval for ${approval.resourceType}`,
    });

    return approval;
  }

  /**
   * Used by future quote/change-order modules.
   * Returns whether the actor can self-approve or must open an approval request.
   */
  async evaluateLimit(
    actor: TenantContext,
    limitType: 'quote.discount' | 'change_order',
    amountCents?: number,
    percent?: number,
  ) {
    if (actor.isOwner || this.permissionResolver.hasPermission(actor, 'approvals.decide')) {
      return { allowed: true, requiresApproval: false as const };
    }

    const limits = await ApprovalLimitModel.find({
      organizationId: actor.organizationId,
      roleId: { $in: actor.roleIds },
      limitType,
      isActive: true,
    }).lean();

    if (!limits.length) {
      return { allowed: false, requiresApproval: true as const, reason: 'No approval limit configured' };
    }

    const within = limits.some((limit) => {
      const amountOk =
        amountCents == null || limit.maxAmountCents == null || amountCents <= limit.maxAmountCents;
      const percentOk =
        percent == null || limit.maxPercent == null || percent <= limit.maxPercent;
      return amountOk && percentOk;
    });

    if (within) {
      return { allowed: true, requiresApproval: false as const };
    }

    return { allowed: false, requiresApproval: true as const, reason: 'Exceeds approval limit' };
  }

  /** Rewrites system roles to the seed. Adds missing grants and removes extras. */
  async syncSystemGrants() {
    await reconcileSystemRoles();
  }

  /**
   * Names and roles for the project assign picker.
   * Does not require the Users page. Office-scoped assigners only see their offices.
   */
  async listAssignees(actor: TenantContext) {
    const canAssign = this.permissionResolver.hasPermission(actor, 'projects.assign');
    const canViewUsers = this.permissionResolver.hasPermission(actor, 'users.view');
    if (!canAssign && !canViewUsers) {
      throw AppError.forbidden('Missing permission: projects.assign');
    }

    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      status: 'active',
      memberKind: { $ne: 'client' },
    };
    const grant = actor.permissions.get('projects.assign') ?? actor.permissions.get('users.view');
    if (grant && grant.scope !== 'organization' && actor.locationIds.length > 0) {
      filter.locationIds = {
        $in: actor.locationIds.map((id) => new Types.ObjectId(id)),
      };
    }

    const rows = await MembershipModel.find(filter)
      .populate('userId', 'firstName lastName status')
      .populate('roleIds', 'name key systemKey')
      .lean();

    return rows.flatMap((row) => {
      const user = row.userId as unknown as {
        _id?: Types.ObjectId;
        firstName?: string;
        lastName?: string;
        status?: string;
      } | null;
      if (!user?._id || user.status !== 'active') return [];
      const roles = (row.roleIds ?? []) as unknown as Array<{
        _id?: Types.ObjectId;
        name?: string;
        key?: string;
        systemKey?: string;
      }>;
      return [
        {
          _id: String(row._id),
          status: row.status,
          isOwner: Boolean(row.isOwner),
          userId: {
            _id: String(user._id),
            firstName: user.firstName ?? '',
            lastName: user.lastName ?? '',
            email: '',
            status: user.status,
          },
          roleIds: roles.flatMap((role) =>
            role?._id
              ? [{ _id: String(role._id), name: role.name ?? '', key: role.key ?? '', systemKey: role.systemKey }]
              : [],
          ),
          locationIds: [],
        },
      ];
    });
  }
}
