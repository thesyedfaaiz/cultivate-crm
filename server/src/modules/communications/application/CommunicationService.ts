import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { toPage, type PageQuery } from '../../../shared/http/pagination.js';
import type {
  EmailAttachment,
  NotificationPort,
} from '../../../infrastructure/notifications/NotificationPort.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { RoleModel } from '../../access/infrastructure/RoleModel.js';
import { UserModel } from '../../identity/infrastructure/UserModel.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import {
  documentBrandIdForWorkType,
  type DocumentBrandId,
} from '../../../shared/documentBrand.js';
import { MessageLogModel } from '../infrastructure/MessageLogModel.js';
import { MessageTemplateModel } from '../infrastructure/MessageTemplateModel.js';
import { StaffAlertDedupeModel } from '../infrastructure/StaffAlertDedupeModel.js';

type Audience = 'client' | 'staff';

const DEFAULT_TEMPLATES: Array<{
  key: string;
  name: string;
  when: string;
  audience: Audience;
  sms: boolean;
  email: boolean;
  enabled: boolean;
  body: string;
}> = [
  {
    key: 'stage-started',
    name: 'Stage started',
    when: 'A stage moves to in progress',
    audience: 'client',
    sms: false,
    email: true,
    enabled: false,
    body: 'Hi {clientName}, {stage} has started on {project}. We will update you when this stage is finished.',
  },
  {
    key: 'stage-done',
    name: 'Stage finished',
    when: 'A stage is marked done',
    audience: 'client',
    sms: false,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {stage} is complete on {project}. The next step is on the schedule.',
  },
  {
    key: 'project-complete',
    name: 'Project complete',
    when: 'The project is closed',
    audience: 'client',
    sms: false,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {project} is complete. Thank you for choosing us.',
  },
  {
    key: 'payment-reminder',
    name: 'Payment reminder',
    when: 'A payment is due or overdue',
    audience: 'client',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, a payment of {amount} for {project} is {status}. The due date is {date}.',
  },
  {
    key: 'warranty-renewal',
    name: 'Warranty renewal',
    when: 'A project warranty is ending or has ended',
    audience: 'client',
    sms: false,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, the warranty for {project} is {status}. The coverage end date is {date}. Reply if you would like to renew or schedule service.',
  },
  {
    key: 'client-birthday',
    name: 'Client birthday',
    when: 'A client birthday is today (organization timezone)',
    audience: 'client',
    sms: true,
    email: false,
    enabled: true,
    body: 'Happy birthday, {clientName}! Wishing you a wonderful day from everyone at {project}.',
  },
  {
    key: 'staff-approval-required',
    name: 'Approval required',
    when: 'A quote or change order needs approval',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Approval needed on {project}: {status}. Open the approvals queue in Cultivate CRM.',
  },
  {
    key: 'staff-payment-received',
    name: 'Payment received',
    when: 'A payment is recorded',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Payment of {amount} recorded for {project} ({clientName}).',
  },
  {
    key: 'staff-payment-due',
    name: 'Payment due',
    when: 'A payment is due or overdue',
    audience: 'staff',
    sms: true,
    email: true,
    enabled: true,
    body: 'Payment of {amount} for {project} ({clientName}) is {status}. Due {date}.',
  },
  {
    key: 'staff-warranty-renewal',
    name: 'Warranty renewal',
    when: 'A completed project warranty is ending or has ended',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Warranty for {project} ({clientName}) is {status}. End date {date}. Follow up on renewal or maintenance.',
  },
  {
    key: 'staff-project-risk-schedule',
    name: 'Schedule risk',
    when: 'An open stage is past its planned due date',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Schedule risk on {project}: {stage} is past due ({date}).',
  },
  {
    key: 'staff-project-risk-money',
    name: 'Money risk',
    when: 'Payments exceed value or balance is overdue',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Money risk on {project} ({clientName}): {status}. Amount {amount}. Due {date}.',
  },
  {
    key: 'staff-drawing-uploaded',
    name: 'Drawing uploaded',
    when: 'A drawing version is uploaded for approval',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: '{stage} on {project} ({clientName}) is waiting for approval.',
  },
  {
    key: 'staff-drawing-approved',
    name: 'Drawing approved',
    when: 'A drawing version is approved',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: '{stage} on {project} ({clientName}) was approved.',
  },
  {
    key: 'staff-drawing-revision',
    name: 'Drawing revision requested',
    when: 'A drawing is sent back with a remark',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: '{stage} on {project} ({clientName}) needs a revision. {status}',
  },
];

const updateTemplateSchema = z
  .object({
    body: z.string().trim().min(1).max(2000).optional(),
    sms: z.boolean().optional(),
    email: z.boolean().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

export type ClientNotifyContext = {
  organizationId: string;
  clientId: string;
  projectId?: string;
  projectName: string;
  stageName?: string;
  amount?: string;
  status?: string;
  date?: string;
  /** Outdoor stays Cultivate. Inspection and construction use MSG Build. */
  brandId?: DocumentBrandId;
};

export type StaffNotifyContext = {
  organizationId: string;
  projectId?: string;
  projectName: string;
  clientId?: string;
  clientName?: string;
  stageName?: string;
  amount?: string;
  status?: string;
  date?: string;
  /** approval | project | users — how to resolve recipients */
  recipientMode: 'approval' | 'project' | 'users';
  projectManagerUserId?: string | null;
  userIds?: string[];
  /** Outdoor stays Cultivate. Inspection and construction use MSG Build. */
  brandId?: DocumentBrandId;
};

export type ClientNotifyOptions = {
  attachments?: EmailAttachment[];
  bodyExtra?: string;
};

type ChannelAttempt = {
  channel: 'Email' | 'SMS';
  to: string;
  mode: 'smtp' | 'console' | 'twilio' | 'ghl' | 'skipped';
  status: 'sent' | 'logged' | 'failed' | 'skipped';
  error?: string;
};

type StaffRecipient = {
  userId: string;
  name: string;
  email?: string;
  phone?: string;
};

function fillBody(
  template: string,
  vars: {
    clientName: string;
    project: string;
    stage: string;
    amount: string;
    status: string;
    date: string;
  },
) {
  return template
    .replaceAll('{clientName}', vars.clientName)
    .replaceAll('{project}', vars.project)
    .replaceAll('{stage}', vars.stage)
    .replaceAll('{amount}', vars.amount)
    .replaceAll('{status}', vars.status)
    .replaceAll('{date}', vars.date);
}

function summarizeOutcome(attempts: ChannelAttempt[]): {
  outcome: 'delivered' | 'logged' | 'partial' | 'failed' | 'skipped';
  delivery: 'smtp' | 'console' | 'mixed' | 'skipped';
} {
  if (attempts.length === 0) return { outcome: 'skipped', delivery: 'skipped' };
  const realSent = attempts.some((a) => a.status === 'sent');
  const failed = attempts.some((a) => a.status === 'failed');
  const loggedOnly = attempts.every((a) => a.status === 'logged' || a.status === 'skipped');
  if (realSent && failed) return { outcome: 'partial', delivery: 'mixed' };
  if (realSent) {
    const modes = new Set(attempts.filter((a) => a.status === 'sent').map((a) => a.mode));
    return {
      outcome: 'delivered',
      delivery: modes.size === 1 && modes.has('smtp') ? 'smtp' : 'mixed',
    };
  }
  if (failed && !loggedOnly) return { outcome: 'failed', delivery: 'console' };
  if (loggedOnly) return { outcome: 'logged', delivery: 'console' };
  return { outcome: 'failed', delivery: 'console' };
}

function serializeLog(row: {
  _id: Types.ObjectId;
  sentAt: Date;
  createdAt?: Date;
  audience?: string | null;
  templateKey: string;
  templateName: string;
  clientId?: Types.ObjectId | null;
  clientName: string;
  userId?: Types.ObjectId | null;
  projectId?: Types.ObjectId | null;
  projectName?: string | null;
  stageName?: string | null;
  amount?: string | null;
  paymentStatus?: string | null;
  dueDate?: string | null;
  subject?: string | null;
  to: string;
  channels?: string[] | null;
  attempts?: ChannelAttempt[] | null;
  outcome?: string | null;
  delivery?: string | null;
  body: string;
}) {
  const attempts = (row.attempts ?? []).map((attempt) => ({
    channel: attempt.channel,
    to: attempt.to,
    mode: attempt.mode,
    status: attempt.status,
    error: attempt.error || undefined,
  }));
  return {
    _id: String(row._id),
    sentAt: row.sentAt,
    createdAt: row.createdAt ?? row.sentAt,
    audience: (row.audience === 'staff' ? 'staff' : 'client') as Audience,
    templateKey: row.templateKey,
    templateName: row.templateName,
    clientId: row.clientId ? String(row.clientId) : undefined,
    clientName: row.clientName,
    userId: row.userId ? String(row.userId) : undefined,
    projectId: row.projectId ? String(row.projectId) : undefined,
    projectName: row.projectName || undefined,
    stageName: row.stageName || undefined,
    amount: row.amount || undefined,
    paymentStatus: row.paymentStatus || undefined,
    dueDate: row.dueDate || undefined,
    subject: row.subject || undefined,
    to: row.to,
    channels: row.channels ?? [],
    attempts,
    outcome: row.outcome || (row.delivery === 'smtp' ? 'delivered' : 'logged'),
    delivery: row.delivery || 'console',
    body: row.body,
  };
}

function personLabel(user: { firstName?: string; lastName?: string; email?: string }) {
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  return name || user.email?.trim() || 'Team member';
}

export class CommunicationService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationPort,
  ) {}

  async listTemplates(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'communications.view');
    await this.ensureTemplates(actor.organizationId);
    return MessageTemplateModel.find({ organizationId: actor.organizationId })
      .sort({ audience: 1, createdAt: 1 })
      .lean();
  }

  async updateTemplate(actor: TenantContext, templateId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'communications.send');
    if (!Types.ObjectId.isValid(templateId)) throw AppError.badRequest('Invalid message');
    const input = updateTemplateSchema.parse(raw);
    const template = await MessageTemplateModel.findOneAndUpdate(
      { _id: templateId, organizationId: actor.organizationId },
      { $set: input },
      { new: true },
    ).lean();
    if (!template) throw AppError.notFound('Message not found');
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'communications.update',
      resourceType: 'message_template',
      resourceId: String(template._id),
      summary: `Updated the ${template.name} message`,
    });
    return template;
  }

  async listLog(actor: TenantContext, paging: PageQuery & { audience?: Audience }) {
    this.permissionResolver.requirePermission(actor, 'communications.view');
    const filter: Record<string, unknown> = { organizationId: actor.organizationId };
    if (paging.audience === 'client' || paging.audience === 'staff') {
      filter.audience = paging.audience;
    }
    const [items, total] = await Promise.all([
      MessageLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((paging.page - 1) * paging.pageSize)
        .limit(paging.pageSize)
        .lean(),
      MessageLogModel.countDocuments(filter),
    ]);
    return toPage(
      items.map((row) => serializeLog(row as never)),
      total,
      paging,
    );
  }

  async getLogById(actor: TenantContext, logId: string) {
    this.permissionResolver.requirePermission(actor, 'communications.view');
    if (!Types.ObjectId.isValid(logId)) throw AppError.badRequest('Invalid log entry');
    const row = await MessageLogModel.findOne({
      _id: logId,
      organizationId: actor.organizationId,
    }).lean();
    if (!row) throw AppError.notFound('Message log not found');
    return serializeLog(row as never);
  }

  /**
   * Sends an enabled client template by key. Each channel is recorded with
   * mode (smtp / console / …) and status (sent / logged / failed).
   */
  async notifyClient(
    templateKey: string,
    context: ClientNotifyContext,
    options?: ClientNotifyOptions,
  ) {
    await this.ensureTemplates(context.organizationId);
    const template = await MessageTemplateModel.findOne({
      organizationId: context.organizationId,
      key: templateKey,
      audience: 'client',
      enabled: true,
    }).lean();
    if (!template) return null;

    const client = await ClientModel.findOne({
      _id: context.clientId,
      organizationId: context.organizationId,
      deletedAt: null,
    })
      .select('name email phone')
      .lean();
    if (!client) return null;

    const clientName = client.name?.trim() || 'there';
    const stageName = context.stageName?.trim() || undefined;
    let body = fillBody(template.body, {
      clientName,
      project: context.projectName,
      stage: stageName || 'this stage',
      amount: context.amount || '',
      status: context.status || '',
      date: context.date || '',
    });
    if (options?.bodyExtra?.trim()) {
      body = `${body}\n\n${options.bodyExtra.trim()}`;
    }
    const subject = `${template.name} — ${context.projectName}`;
    const brandId = await this.resolveBrandId(
      context.organizationId,
      context.projectId,
      context.brandId,
    );
    const emailTo = client.email?.trim();
    const smsTo = client.phone?.trim();
    const attempts = await this.deliverChannels({
      email: Boolean(template.email),
      sms: Boolean(template.sms),
      emailTo,
      smsTo,
      subject,
      body,
      attachments: options?.attachments,
      brandId,
      missingEmailError: 'Client has no email address',
      missingSmsError: 'Client has no phone number',
    });

    return this.persistLog({
      organizationId: context.organizationId,
      audience: 'client',
      templateKey: template.key,
      templateName: template.name,
      clientId: client._id,
      clientName,
      projectId: context.projectId,
      projectName: context.projectName,
      stageName,
      amount: context.amount,
      paymentStatus: context.status,
      dueDate: context.date,
      subject,
      body,
      attempts,
      emailTo,
      smsTo,
    });
  }

  /**
   * Sends an enabled staff template to resolved users (permission / project roles).
   */
  async notifyStaff(templateKey: string, context: StaffNotifyContext) {
    await this.ensureTemplates(context.organizationId);
    const template = await MessageTemplateModel.findOne({
      organizationId: context.organizationId,
      key: templateKey,
      audience: 'staff',
      enabled: true,
    }).lean();
    if (!template) return null;

    const recipients = await this.resolveStaffRecipients(context);
    if (recipients.length === 0) return null;

    const clientName = context.clientName?.trim() || 'Client';
    const stageName = context.stageName?.trim() || undefined;
    const body = fillBody(template.body, {
      clientName,
      project: context.projectName,
      stage: stageName || 'this stage',
      amount: context.amount || '',
      status: context.status || '',
      date: context.date || '',
    });
    const subject = `${template.name} — ${context.projectName}`;
    const brandId = await this.resolveBrandId(
      context.organizationId,
      context.projectId,
      context.brandId,
    );
    const logs = [];

    for (const person of recipients) {
      const attempts = await this.deliverChannels({
        email: Boolean(template.email),
        sms: Boolean(template.sms),
        emailTo: person.email,
        smsTo: person.phone,
        subject,
        body,
        brandId,
        missingEmailError: 'Staff member has no email',
        missingSmsError: 'Staff member has no phone',
      });
      const log = await this.persistLog({
        organizationId: context.organizationId,
        audience: 'staff',
        templateKey: template.key,
        templateName: template.name,
        clientId: context.clientId,
        clientName: person.name,
        userId: person.userId,
        projectId: context.projectId,
        projectName: context.projectName,
        stageName,
        amount: context.amount,
        paymentStatus: context.status,
        dueDate: context.date,
        subject,
        body,
        attempts,
        emailTo: person.email,
        smsTo: person.phone,
      });
      if (log) logs.push(log);
    }

    return logs.length > 0 ? logs : null;
  }

  /** Writes a staff log when a drawing notice has nobody left to email. */
  async recordStaffWithNoRecipient(input: {
    organizationId: string;
    templateKey: string;
    projectId?: string;
    projectName: string;
    clientName: string;
    stageName: string;
    status?: string;
    reason: string;
  }) {
    await this.ensureTemplates(input.organizationId);
    const template = await MessageTemplateModel.findOne({
      organizationId: input.organizationId,
      key: input.templateKey,
      audience: 'staff',
    }).lean();
    if (!template) return null;
    const body = `${fillBody(template.body, {
      clientName: input.clientName,
      project: input.projectName,
      stage: input.stageName,
      amount: '',
      status: input.status || '',
      date: '',
    })} ${input.reason}`;
    const log = await MessageLogModel.create({
      organizationId: input.organizationId,
      audience: 'staff',
      templateKey: template.key,
      templateName: template.name,
      clientName: 'Nobody to email',
      projectId: input.projectId,
      projectName: input.projectName,
      stageName: input.stageName,
      paymentStatus: input.status || undefined,
      subject: `${template.name} — ${input.projectName}`,
      to: input.reason,
      channels: ['Email'],
      attempts: [
        {
          channel: 'Email',
          to: 'Nobody to email',
          mode: 'skipped',
          status: 'skipped',
          error: input.reason,
        },
      ],
      outcome: 'skipped',
      delivery: 'skipped',
      body,
      sentAt: new Date(),
    });
    return serializeLog(log.toObject() as never);
  }

  /** Claim a once-per-day send slot for a staff risk alert. Returns false if already sent today. */
  async claimDailyStaffAlert(input: {
    organizationId: string;
    templateKey: string;
    projectId: string;
    dayKey: string;
  }) {
    try {
      await StaffAlertDedupeModel.create({
        organizationId: input.organizationId,
        templateKey: input.templateKey,
        projectId: input.projectId,
        dayKey: input.dayKey,
        sentAt: new Date(),
      });
      return true;
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 11000) return false;
      throw error;
    }
  }

  private async resolveStaffRecipients(context: StaffNotifyContext): Promise<StaffRecipient[]> {
    if (context.recipientMode === 'users') {
      const ids = (context.userIds ?? []).filter((id) => Types.ObjectId.isValid(id));
      if (ids.length === 0) return [];
      const users = await UserModel.find({
        _id: { $in: ids },
        status: { $ne: 'disabled' },
      })
        .select('firstName lastName email phone status')
        .lean();
      return this.dedupeRecipients(
        users.map((user) => ({
          userId: String(user._id),
          name: personLabel(user),
          email: user.email?.trim() || undefined,
          phone: user.phone?.trim() || undefined,
        })),
      );
    }

    if (context.recipientMode === 'approval') {
      return this.usersWithPermission(context.organizationId, 'approvals.decide', true);
    }

    const assignedIds = [context.projectManagerUserId].filter((id): id is string =>
      Boolean(id && Types.ObjectId.isValid(id)),
    );

    if (assignedIds.length > 0) {
      const users = await UserModel.find({
        _id: { $in: assignedIds },
        status: { $ne: 'disabled' },
      })
        .select('firstName lastName email phone status')
        .lean();
      const byId = new Map(users.map((user) => [String(user._id), user]));
      const fromProject: StaffRecipient[] = [];
      for (const id of assignedIds) {
        const user = byId.get(id);
        if (!user) continue;
        fromProject.push({
          userId: id,
          name: personLabel(user),
          email: user.email?.trim() || undefined,
          phone: user.phone?.trim() || undefined,
        });
      }
      if (fromProject.length > 0) return this.dedupeRecipients(fromProject);
    }

    return this.usersWithPermission(context.organizationId, 'projects.manage', true);
  }

  private async usersWithPermission(
    organizationId: string,
    permissionKey: string,
    includeOwners: boolean,
  ): Promise<StaffRecipient[]> {
    const roles = await RoleModel.find({
      organizationId,
      deletedAt: null,
      'permissions.permissionKey': permissionKey,
    })
      .select('_id')
      .lean();
    const roleIds = roles.map((role) => role._id);
    const membershipFilter: Record<string, unknown> = {
      organizationId,
      status: 'active',
    };
    if (includeOwners && roleIds.length > 0) {
      membershipFilter.$or = [{ isOwner: true }, { roleIds: { $in: roleIds } }];
    } else if (includeOwners) {
      membershipFilter.isOwner = true;
    } else if (roleIds.length > 0) {
      membershipFilter.roleIds = { $in: roleIds };
    } else {
      return [];
    }

    const memberships = await MembershipModel.find(membershipFilter).select('userId').lean();
    const userIds = [...new Set(memberships.map((row) => String(row.userId)))];
    if (userIds.length === 0) return [];

    const users = await UserModel.find({
      _id: { $in: userIds },
      status: { $ne: 'disabled' },
    })
      .select('firstName lastName email phone')
      .lean();

    return this.dedupeRecipients(
      users.map((user) => ({
        userId: String(user._id),
        name: personLabel(user),
        email: user.email?.trim() || undefined,
        phone: user.phone?.trim() || undefined,
      })),
    );
  }

  private dedupeRecipients(rows: StaffRecipient[]) {
    const seen = new Set<string>();
    const out: StaffRecipient[] = [];
    for (const row of rows) {
      if (seen.has(row.userId)) continue;
      seen.add(row.userId);
      if (!row.email && !row.phone) continue;
      out.push(row);
    }
    return out;
  }

  /** Inspection and construction jobs use the MSG Build shell. Outdoor stays Cultivate. */
  private async resolveBrandId(
    organizationId: string,
    projectId?: string,
    explicit?: DocumentBrandId,
  ): Promise<DocumentBrandId | undefined> {
    if (explicit) return explicit;
    if (!projectId || !Types.ObjectId.isValid(projectId)) return undefined;
    const project = await ProjectModel.findOne({
      _id: projectId,
      organizationId,
      deletedAt: null,
    })
      .select('workType')
      .lean();
    return project ? documentBrandIdForWorkType(project.workType) : undefined;
  }

  private async deliverChannels(input: {
    email: boolean;
    sms: boolean;
    emailTo?: string;
    smsTo?: string;
    subject: string;
    body: string;
    attachments?: EmailAttachment[];
    brandId?: DocumentBrandId;
    missingEmailError: string;
    missingSmsError: string;
  }): Promise<ChannelAttempt[]> {
    const attempts: ChannelAttempt[] = [];

    if (input.email) {
      if (!input.emailTo) {
        attempts.push({
          channel: 'Email',
          to: '(no email)',
          mode: 'skipped',
          status: 'skipped',
          error: input.missingEmailError,
        });
      } else if (this.notifications.canDeliverEmail()) {
        try {
          await this.notifications.sendEmail({
            to: input.emailTo,
            subject: input.subject,
            text: input.body,
            attachments: input.attachments,
            brandId: input.brandId,
          });
          attempts.push({ channel: 'Email', to: input.emailTo, mode: 'smtp', status: 'sent' });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Email send failed';
          console.error('[email] message failed', error);
          attempts.push({
            channel: 'Email',
            to: input.emailTo,
            mode: 'smtp',
            status: 'failed',
            error: message,
          });
        }
      } else {
        await this.notifications.sendEmail({
          to: input.emailTo,
          subject: input.subject,
          text: input.body,
          attachments: input.attachments,
          brandId: input.brandId,
        });
        attempts.push({ channel: 'Email', to: input.emailTo, mode: 'console', status: 'logged' });
      }
    }

    if (input.sms) {
      if (!input.smsTo) {
        attempts.push({
          channel: 'SMS',
          to: '(no phone)',
          mode: 'skipped',
          status: 'skipped',
          error: input.missingSmsError,
        });
      } else if (this.notifications.canDeliverSms()) {
        try {
          await this.notifications.sendSms({ to: input.smsTo, body: input.body });
          attempts.push({ channel: 'SMS', to: input.smsTo, mode: 'ghl', status: 'sent' });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'SMS send failed';
          console.error('[sms] message failed', error);
          attempts.push({
            channel: 'SMS',
            to: input.smsTo,
            mode: 'ghl',
            status: 'failed',
            error: message,
          });
        }
      } else {
        await this.notifications.sendSms({ to: input.smsTo, body: input.body });
        attempts.push({ channel: 'SMS', to: input.smsTo, mode: 'console', status: 'logged' });
      }
    }

    return attempts;
  }

  private async persistLog(input: {
    organizationId: string;
    audience: Audience;
    templateKey: string;
    templateName: string;
    clientId?: string | Types.ObjectId;
    clientName: string;
    userId?: string;
    projectId?: string;
    projectName?: string;
    stageName?: string;
    amount?: string;
    paymentStatus?: string;
    dueDate?: string;
    subject: string;
    body: string;
    attempts: ChannelAttempt[];
    emailTo?: string;
    smsTo?: string;
  }) {
    const actionable = input.attempts.filter((a) => a.status !== 'skipped');
    if (actionable.length === 0 && input.attempts.every((a) => a.status === 'skipped')) {
      return null;
    }

    const channels = actionable.map((a) => a.channel);
    const { outcome, delivery } = summarizeOutcome(input.attempts);
    const to = actionable.map((a) => a.to).join(' · ');

    const log = await MessageLogModel.create({
      organizationId: input.organizationId,
      audience: input.audience,
      templateKey: input.templateKey,
      templateName: input.templateName,
      clientId: input.clientId,
      clientName: input.clientName,
      userId: input.userId,
      projectId: input.projectId,
      projectName: input.projectName,
      stageName: input.stageName,
      amount: input.amount || undefined,
      paymentStatus: input.paymentStatus || undefined,
      dueDate: input.dueDate || undefined,
      subject: input.subject,
      to: to || [input.emailTo, input.smsTo].filter(Boolean).join(' · ') || '—',
      channels,
      attempts: input.attempts,
      outcome,
      delivery,
      body: input.body,
      sentAt: new Date(),
    });

    return serializeLog(log.toObject() as never);
  }

  /**
   * Upserts every default template key. Existing rows keep custom wording;
   * missing keys are inserted. One-time nudge: stage-started default-off when
   * still using legacy “everything on” seed.
   */
  async ensureTemplates(organizationId: string) {
    const existing = await MessageTemplateModel.find({ organizationId }).lean();
    const byKey = new Map(existing.map((row) => [row.key, row]));

    for (const template of DEFAULT_TEMPLATES) {
      if (byKey.has(template.key)) continue;
      try {
        await MessageTemplateModel.create({ ...template, organizationId });
      } catch (error) {
        const code = (error as { code?: number }).code;
        if (code !== 11000) throw error;
      }
    }

    // Quiet noisy stage-started once for legacy rows that never had audience set.
    await MessageTemplateModel.updateOne(
      { organizationId, key: 'stage-started', audience: { $exists: false } },
      { $set: { enabled: false, sms: false, audience: 'client' } },
    );

    // Backfill audience on remaining legacy client rows.
    await MessageTemplateModel.updateMany(
      { organizationId, audience: { $exists: false } },
      { $set: { audience: 'client' } },
    );
    await MessageTemplateModel.updateMany(
      {
        organizationId,
        key: {
          $in: [
            'staff-approval-required',
            'staff-payment-received',
            'staff-payment-due',
            'staff-project-risk-schedule',
            'staff-project-risk-money',
            'staff-drawing-uploaded',
            'staff-drawing-approved',
            'staff-drawing-revision',
          ],
        },
        audience: { $ne: 'staff' },
      },
      { $set: { audience: 'staff' } },
    );
  }
}
