import { createHash, randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { clientLocationIdList } from '../../clients/domain/clientLocations.js';
import { InviteModel } from '../../access/infrastructure/InviteModel.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { RoleModel } from '../../access/infrastructure/RoleModel.js';
import { UserModel } from '../../identity/infrastructure/UserModel.js';
import { AuditService } from '../../audit/application/AuditService.js';
import type { NotificationPort } from '../../../infrastructure/notifications/NotificationPort.js';
import { emailCtaButton, escapeHtml } from '../../../infrastructure/notifications/emailLayout.js';
import { env } from '../../../config/env.js';

export class ClientPortalInviteService {
  constructor(private readonly permissions: PermissionResolver, private readonly audit: AuditService, private readonly notifications: NotificationPort) {}

  private async client(actor: TenantContext, clientId: string) {
    this.permissions.requirePermission(actor, 'clients.portal_invite');
    if (!Types.ObjectId.isValid(clientId)) throw AppError.notFound('Client not found');
    const client = await ClientModel.findOne({ _id: clientId, organizationId: actor.organizationId, deletedAt: null }).lean();
    if (!client) throw AppError.notFound('Client not found');
    this.permissions.assertResourceAccess(actor, 'clients.portal_invite', { locationIds: clientLocationIdList(client) });
    return client;
  }

  async status(actor: TenantContext, clientId: string) {
    const client = await this.client(actor, clientId);
    const [memberships, invites] = await Promise.all([
      MembershipModel.find({ organizationId: actor.organizationId, clientId: client._id, memberKind: 'client' }).populate('userId', 'email firstName lastName').lean(),
      InviteModel.find({ organizationId: actor.organizationId, clientId: client._id, memberKind: 'client', status: 'pending' }).sort({ createdAt: -1 }).lean(),
    ]);
    return { email: client.email ?? null, memberships: memberships.map((m) => ({ id: String(m._id), status: m.status, email: (m.userId as unknown as { email?: string })?.email ?? '', userId: String((m.userId as unknown as { _id?: Types.ObjectId })?._id ?? m.userId) })), invites: invites.map((i) => ({ id: String(i._id), email: i.email, expiresAt: i.expiresAt })) };
  }

  async invite(actor: TenantContext, clientId: string) {
    const client = await this.client(actor, clientId);
    const email = client.email?.trim().toLowerCase();
    if (!email) throw AppError.badRequest('Add an email to the client before inviting them');
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      if (existing.status !== 'active') throw AppError.conflict('This email belongs to a disabled account');
      const membership = await MembershipModel.findOne({ organizationId: actor.organizationId, userId: existing._id }).lean();
      if (membership && (membership.memberKind !== 'client' || String(membership.clientId) !== clientId)) throw AppError.conflict('This email already belongs to another membership in this organization');
      if (membership?.status === 'active') throw AppError.conflict('Portal access is already active');
    }
    const role = await RoleModel.findOne({ organizationId: actor.organizationId, systemKey: 'client', deletedAt: null }).lean();
    if (!role) throw AppError.internal('Client portal role is missing');
    if (await InviteModel.exists({ organizationId: actor.organizationId, clientId: client._id, memberKind: 'client', status: 'pending', createdAt: { $gt: new Date(Date.now() - 60_000) } })) throw AppError.conflict('Please wait a minute before sending another invite');
    await InviteModel.updateMany({ organizationId: actor.organizationId, clientId: client._id, memberKind: 'client', status: 'pending' }, { $set: { status: 'revoked' } });
    const token = randomBytes(32).toString('hex');
    const invite = await InviteModel.create({ organizationId: actor.organizationId, memberKind: 'client', clientId: client._id, email, roleIds: [role._id], locationIds: [], tokenHash: createHash('sha256').update(token).digest('hex'), invitedByUserId: actor.userId, expiresAt: new Date(Date.now() + 7 * 86400000), status: 'pending' });
    const inviteUrl = `${env.CLIENT_ORIGIN}/accept-invite?token=${token}`;
    const canEmail = this.notifications.canDeliverEmail();
    let delivered = false;
    if (canEmail) {
      try {
        await this.notifications.sendEmail({ to: email, subject: `Your ${env.APP_NAME} portal invite`, heading: 'Your project portal is ready', text: `Accept your invite: ${inviteUrl}\nThis link expires in 7 days.`, html: `<p style="font-size:15px">You've been invited to view your projects and documents in ${escapeHtml(env.APP_NAME)}.</p>${emailCtaButton('Open your portal', inviteUrl)}<p>This link expires in 7 days.</p>` });
        delivered = true;
      } catch {
        console.warn('[portal invite] Email delivery failed');
      }
    }
    await this.audit.record({ organizationId: actor.organizationId, actorUserId: actor.userId, action: 'clients.portal_invite', resourceType: 'client', resourceId: clientId, summary: `Invited ${email} to client portal` });
    return { id: String(invite._id), email, expiresAt: invite.expiresAt, inviteUrl: delivered && env.NODE_ENV !== 'development' ? undefined : inviteUrl };
  }

  async revoke(actor: TenantContext, clientId: string, inviteId: string) {
    await this.client(actor, clientId);
    if (!Types.ObjectId.isValid(inviteId)) throw AppError.notFound('Invite not found');
    const invite = await InviteModel.findOneAndUpdate({ _id: inviteId, organizationId: actor.organizationId, clientId, memberKind: 'client', status: 'pending' }, { $set: { status: 'revoked' } });
    if (!invite) throw AppError.notFound('Invite not found');
    await this.audit.record({ organizationId: actor.organizationId, actorUserId: actor.userId, action: 'clients.portal_invite_revoke', resourceType: 'invite', resourceId: inviteId, summary: 'Revoked client portal invite' });
    return { revoked: true };
  }

  async disable(actor: TenantContext, clientId: string, membershipId: string) {
    await this.client(actor, clientId);
    if (!Types.ObjectId.isValid(membershipId)) throw AppError.notFound('Portal membership not found');
    const membership = await MembershipModel.findOneAndUpdate({ _id: membershipId, organizationId: actor.organizationId, clientId, memberKind: 'client', status: 'active' }, { $set: { status: 'disabled', disabledAt: new Date() } });
    if (!membership) throw AppError.notFound('Active portal membership not found');
    await this.audit.record({ organizationId: actor.organizationId, actorUserId: actor.userId, action: 'clients.portal_disable', resourceType: 'membership', resourceId: membershipId, summary: 'Disabled client portal access' });
    return { disabled: true };
  }
}
