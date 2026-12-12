import { createHash, randomBytes } from 'crypto';
import { Types } from 'mongoose';
import { z } from 'zod';
import { UserModel } from '../infrastructure/UserModel.js';
import { RefreshSessionModel } from '../infrastructure/RefreshSessionModel.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { InviteModel } from '../../access/infrastructure/InviteModel.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { OrganizationBootstrapService } from '../../organization/application/OrganizationBootstrapService.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import type { NotificationPort } from '../../../infrastructure/notifications/NotificationPort.js';
import {
  emailCtaButton,
  escapeHtml,
} from '../../../infrastructure/notifications/emailLayout.js';
import { hashPassword, verifyPassword } from '../../../infrastructure/security/password.js';
import { storedPhone } from '../../../shared/phone.js';
import {
  createAuthTokens,
  hashToken,
  verifyRefreshToken,
} from '../../../infrastructure/security/tokens.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { env } from '../../../config/env.js';

const locationSchema = z.object({
  name: z.string().min(1).max(120),
  code: z.string().max(20).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  country: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
});

export const signupSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  phone: z.string().max(40).optional(),
  companyName: z.string().min(2).max(160),
  legalName: z.string().max(160).optional(),
  currency: z.string().length(3).optional(),
  timezone: z.string().max(80).optional(),
  locations: z.array(locationSchema).min(1),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  organizationId: z.string().optional(),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(10),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  password: z.string().min(8).max(128),
  phone: z.string().max(40).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8).max(128),
});

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function refreshExpiryDate() {
  const match = /^(\d+)([dhms])$/.exec(env.JWT_REFRESH_EXPIRES_IN);
  const amount = match ? Number(match[1]) : 7;
  const unit = match?.[2] ?? 'd';
  const ms =
    unit === 'd'
      ? amount * 24 * 60 * 60 * 1000
      : unit === 'h'
        ? amount * 60 * 60 * 1000
        : unit === 'm'
          ? amount * 60 * 1000
          : amount * 1000;
  return new Date(Date.now() + ms);
}

export class AuthService {
  constructor(
    private readonly bootstrapService: OrganizationBootstrapService,
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationPort,
  ) {}

  private async issueSession(userId: string, meta?: { ipAddress?: string; userAgent?: string }) {
    const tokens = createAuthTokens(userId);
    await RefreshSessionModel.create({
      userId: new Types.ObjectId(userId),
      sessionId: tokens.sessionId,
      tokenHash: hashToken(tokens.refreshToken),
      expiresAt: refreshExpiryDate(),
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });
    return tokens;
  }

  private async serializeSession(userId: string, preferredOrganizationId?: string) {
    const user = await UserModel.findById(userId).lean();
    if (!user || user.status !== 'active') {
      throw AppError.unauthorized('Account is disabled');
    }

    const memberships = await MembershipModel.find({
      userId,
      status: { $in: ['active', 'invited'] },
    })
      .populate('organizationId', 'name slug currency timezone status')
      .lean();

    const activeMemberships = memberships.filter((item) => item.status === 'active');
    if (!activeMemberships.length) {
      throw AppError.forbidden('No active organization membership');
    }

    const selected =
      activeMemberships.find((item) => String(item.organizationId._id ?? item.organizationId) === preferredOrganizationId) ??
      activeMemberships[0];

    if (!selected) {
      throw AppError.forbidden('No active organization membership');
    }

    const organizationId = String(
      (selected.organizationId as { _id?: Types.ObjectId })._id ?? selected.organizationId,
    );

    const tenant = await this.permissionResolver.buildTenantContext(userId, organizationId);
    const locations = await LocationModel.find({
      organizationId,
      deletedAt: null,
      isActive: true,
    })
      .sort({ isPrimary: -1, name: 1 })
      .lean();

    const organization = await OrganizationModel.findById(organizationId).lean();

    return {
      user: {
        id: String(user._id),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        status: user.status,
      },
      organization: organization
        ? {
            id: String(organization._id),
            name: organization.name,
            slug: organization.slug,
            currency: organization.currency,
            timezone: organization.timezone,
            logoUrl: organization.logoUrl ?? null,
          }
        : null,
      membership: {
        id: tenant.membershipId,
        isOwner: tenant.isOwner,
        roleIds: tenant.roleIds,
        locationIds: tenant.locationIds,
      },
      permissions: this.permissionResolver.toSerializablePermissions(tenant),
      locations: locations.map((location) => ({
        id: String(location._id),
        name: location.name,
        code: location.code,
        isPrimary: location.isPrimary,
        city: location.address?.city,
        state: location.address?.state,
      })),
      memberships: activeMemberships.map((item) => {
        const org = item.organizationId as unknown as {
          _id: Types.ObjectId;
          name: string;
          slug: string;
        };
        return {
          membershipId: String(item._id),
          organizationId: String(org._id),
          organizationName: org.name,
          organizationSlug: org.slug,
          isOwner: item.isOwner,
        };
      }),
    };
  }

  async signup(
    raw: unknown,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const input = signupSchema.parse(raw);
    const email = input.email.toLowerCase();

    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await UserModel.create({
      email,
      passwordHash,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      phone: storedPhone(input.phone),
      status: 'active',
      emailVerifiedAt: new Date(),
      lastLoginAt: new Date(),
    });

    const bootstrapped = await this.bootstrapService.createOrganizationWithDefaults({
      name: input.companyName,
      legalName: input.legalName,
      currency: input.currency,
      timezone: input.timezone,
      primaryEmail: email,
      primaryPhone: input.phone,
      locations: input.locations,
      createdByUserId: String(user._id),
    });

    const tokens = await this.issueSession(String(user._id), meta);

    await this.auditService.record({
      organizationId: String(bootstrapped.organization._id),
      actorUserId: String(user._id),
      action: 'auth.signup',
      resourceType: 'organization',
      resourceId: String(bootstrapped.organization._id),
      summary: `Created company ${bootstrapped.organization.name}`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    const session = await this.serializeSession(
      String(user._id),
      String(bootstrapped.organization._id),
    );

    return { ...session, tokens };
  }

  async login(raw: unknown, meta?: { ipAddress?: string; userAgent?: string }) {
    const input = loginSchema.parse(raw);
    const user = await UserModel.findOne({ email: input.email.toLowerCase() });
    if (!user) {
      throw AppError.unauthorized('Invalid email or password');
    }
    if (user.status !== 'active') {
      throw AppError.unauthorized('Account is disabled');
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw AppError.unauthorized('Invalid email or password');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await this.issueSession(String(user._id), meta);
    const session = await this.serializeSession(String(user._id), input.organizationId);

    await this.auditService.record({
      organizationId: session.organization?.id,
      actorUserId: String(user._id),
      action: 'auth.login',
      resourceType: 'user',
      resourceId: String(user._id),
      summary: 'User signed in',
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return { ...session, tokens };
  }

  async refresh(refreshToken: string, meta?: { ipAddress?: string; userAgent?: string }) {
    const payload = verifyRefreshToken(refreshToken);
    const session = await RefreshSessionModel.findOne({
      sessionId: payload.sid,
      userId: payload.sub,
      revokedAt: null,
    });

    if (!session || session.tokenHash !== hashToken(refreshToken)) {
      throw AppError.unauthorized('Refresh session is invalid');
    }
    if (session.expiresAt.getTime() < Date.now()) {
      throw AppError.unauthorized('Refresh session expired');
    }

    session.revokedAt = new Date();
    await session.save();

    const tokens = await this.issueSession(payload.sub, meta);
    const serialized = await this.serializeSession(payload.sub);
    return { ...serialized, tokens };
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) {
      return;
    }
    try {
      const payload = verifyRefreshToken(refreshToken);
      await RefreshSessionModel.updateOne(
        { sessionId: payload.sid, userId: payload.sub, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    } catch {
      // Idempotent logout
    }
  }

  async me(userId: string, organizationId?: string) {
    return this.serializeSession(userId, organizationId);
  }

  async switchOrganization(userId: string, organizationId: string) {
    const membership = await MembershipModel.findOne({
      userId,
      organizationId,
      status: 'active',
    }).lean();
    if (!membership) {
      throw AppError.forbidden('No active membership for this organization');
    }
    return this.serializeSession(userId, organizationId);
  }

  async forgotPassword(raw: unknown) {
    const input = forgotPasswordSchema.parse(raw);
    const user = await UserModel.findOne({ email: input.email.toLowerCase() });
    if (!user) {
      return { message: 'If that email exists, a reset link was sent' };
    }

    const token = randomBytes(32).toString('hex');
    user.passwordResetTokenHash = sha256(token);
    user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.CLIENT_ORIGIN}/reset-password?token=${token}`;
    await this.notifications.sendEmail({
      to: user.email,
      subject: `${env.APP_NAME} password reset`,
      heading: 'Reset your password',
      text: [
        'We received a request to reset your Cultivate CRM password.',
        '',
        `Open this link to choose a new password (expires in 1 hour):`,
        resetUrl,
        '',
        'If you did not request this, you can ignore this email.',
      ].join('\n'),
      html: [
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#152018;">We received a request to reset your Cultivate CRM password.</p>`,
        emailCtaButton('Choose a new password', resetUrl),
        `<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#6d7669;">This link expires in 1 hour. If you did not request a reset, you can ignore this email.</p>`,
        `<p style="margin:0;font-size:13px;color:#6d7669;">Account: ${escapeHtml(user.email)}</p>`,
      ].join(''),
    });

    return { message: 'If that email exists, a reset link was sent' };
  }

  async resetPassword(raw: unknown) {
    const input = resetPasswordSchema.parse(raw);
    const user = await UserModel.findOne({
      passwordResetTokenHash: sha256(input.token),
      passwordResetExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      throw AppError.badRequest('Reset token is invalid or expired');
    }

    user.passwordHash = await hashPassword(input.password);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();

    await RefreshSessionModel.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );

    await this.auditService.record({
      actorUserId: String(user._id),
      action: 'auth.password_reset',
      resourceType: 'user',
      resourceId: String(user._id),
      summary: 'Password reset completed',
    });

    return { message: 'Password updated' };
  }

  async acceptInvite(raw: unknown, meta?: { ipAddress?: string; userAgent?: string }) {
    const input = acceptInviteSchema.parse(raw);
    const invite = await InviteModel.findOne({
      tokenHash: sha256(input.token),
      status: 'pending',
      expiresAt: { $gt: new Date() },
    });
    if (!invite) {
      throw AppError.badRequest('Invite is invalid or expired');
    }

    let user = await UserModel.findOne({ email: invite.email });
    if (user) {
      const existingMembership = await MembershipModel.findOne({
        organizationId: invite.organizationId,
        userId: user._id,
      });
      if (existingMembership) {
        throw AppError.conflict('You already belong to this organization');
      }
    } else {
      user = await UserModel.create({
        email: invite.email,
        passwordHash: await hashPassword(input.password),
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        phone: storedPhone(input.phone) || storedPhone(invite.phone),
        status: 'active',
        emailVerifiedAt: new Date(),
      });
    }

    await MembershipModel.create({
      organizationId: invite.organizationId,
      userId: user._id,
      status: 'active',
      roleIds: invite.roleIds,
      locationIds: invite.locationIds,
      isOwner: false,
      invitedByUserId: invite.invitedByUserId,
      invitedAt: invite.createdAt,
      joinedAt: new Date(),
    });

    invite.status = 'accepted';
    invite.acceptedAt = new Date();
    invite.acceptedUserId = user._id;
    await invite.save();

    const tokens = await this.issueSession(String(user._id), meta);
    const session = await this.serializeSession(String(user._id), String(invite.organizationId));

    await this.auditService.record({
      organizationId: String(invite.organizationId),
      actorUserId: String(user._id),
      action: 'auth.accept_invite',
      resourceType: 'membership',
      resourceId: session.membership.id,
      summary: `Accepted invite to organization`,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return { ...session, tokens };
  }
}
