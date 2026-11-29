import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { toPage, type PageQuery } from '../../../shared/http/pagination.js';
import type { NotificationPort } from '../../../infrastructure/notifications/NotificationPort.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { MessageLogModel } from '../infrastructure/MessageLogModel.js';
import { MessageTemplateModel } from '../infrastructure/MessageTemplateModel.js';

const DEFAULT_TEMPLATES = [
  {
    key: 'stage-started',
    name: 'Stage started',
    when: 'A stage moves to in progress',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {stage} has started on {project}. We will update you when this stage is finished.',
  },
  {
    key: 'stage-done',
    name: 'Stage finished',
    when: 'A stage is marked done',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {stage} is complete on {project}. The next step is on the schedule.',
  },
  {
    key: 'project-complete',
    name: 'Project complete',
    when: 'The project is closed',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {project} is complete. Thank you for choosing us.',
  },
  {
    key: 'payment-reminder',
    name: 'Payment reminder',
    when: 'A payment is due or overdue',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, a payment of {amount} for {project} is {status}. The due date is {date}.',
  },
] as const;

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
};

type ChannelAttempt = {
  channel: 'Email' | 'SMS';
  to: string;
  mode: 'smtp' | 'console' | 'twilio' | 'ghl' | 'skipped';
  status: 'sent' | 'logged' | 'failed' | 'skipped';
  error?: string;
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
  templateKey: string;
  templateName: string;
  clientId?: Types.ObjectId | null;
  clientName: string;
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
    templateKey: row.templateKey,
    templateName: row.templateName,
    clientId: row.clientId ? String(row.clientId) : undefined,
    clientName: row.clientName,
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

export class CommunicationService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationPort,
  ) {}

  async listTemplates(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'communications.view');
    await this.ensureTemplates(actor.organizationId);
    return MessageTemplateModel.find({ organizationId: actor.organizationId }).sort({ createdAt: -1 }).lean();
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

  async listLog(actor: TenantContext, paging: PageQuery) {
    this.permissionResolver.requirePermission(actor, 'communications.view');
    const filter = { organizationId: actor.organizationId };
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
  async notifyClient(templateKey: string, context: ClientNotifyContext) {
    await this.ensureTemplates(context.organizationId);
    const template = await MessageTemplateModel.findOne({
      organizationId: context.organizationId,
      key: templateKey,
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
    const body = fillBody(template.body, {
      clientName,
      project: context.projectName,
      stage: stageName || 'this stage',
      amount: context.amount || '',
      status: context.status || '',
      date: context.date || '',
    });
    const subject = `${template.name} — ${context.projectName}`;
    const emailTo = client.email?.trim();
    const smsTo = client.phone?.trim();
    const attempts: ChannelAttempt[] = [];

    if (template.email) {
      if (!emailTo) {
        attempts.push({
          channel: 'Email',
          to: '(no client email)',
          mode: 'skipped',
          status: 'skipped',
          error: 'Client has no email address',
        });
      } else if (this.notifications.canDeliverEmail()) {
        try {
          await this.notifications.sendEmail({ to: emailTo, subject, text: body });
          attempts.push({ channel: 'Email', to: emailTo, mode: 'smtp', status: 'sent' });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Email send failed';
          console.error('[email] client message failed', error);
          attempts.push({
            channel: 'Email',
            to: emailTo,
            mode: 'smtp',
            status: 'failed',
            error: message,
          });
        }
      } else {
        await this.notifications.sendEmail({ to: emailTo, subject, text: body });
        attempts.push({ channel: 'Email', to: emailTo, mode: 'console', status: 'logged' });
      }
    }

    if (template.sms) {
      if (!smsTo) {
        attempts.push({
          channel: 'SMS',
          to: '(no client phone)',
          mode: 'skipped',
          status: 'skipped',
          error: 'Client has no phone number',
        });
      } else if (this.notifications.canDeliverSms()) {
        try {
          await this.notifications.sendSms({ to: smsTo, body });
          attempts.push({ channel: 'SMS', to: smsTo, mode: 'ghl', status: 'sent' });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'SMS send failed';
          console.error('[sms] client message failed', error);
          attempts.push({
            channel: 'SMS',
            to: smsTo,
            mode: 'ghl',
            status: 'failed',
            error: message,
          });
        }
      } else {
        await this.notifications.sendSms({ to: smsTo, body });
        attempts.push({ channel: 'SMS', to: smsTo, mode: 'console', status: 'logged' });
      }
    }

    const actionable = attempts.filter((a) => a.status !== 'skipped');
    if (actionable.length === 0 && attempts.every((a) => a.status === 'skipped')) {
      return null;
    }

    const channels = attempts.filter((a) => a.status !== 'skipped').map((a) => a.channel);
    const { outcome, delivery } = summarizeOutcome(attempts);
    const to = attempts
      .filter((a) => a.status !== 'skipped')
      .map((a) => a.to)
      .join(' · ');

    const log = await MessageLogModel.create({
      organizationId: context.organizationId,
      templateKey: template.key,
      templateName: template.name,
      clientId: client._id,
      clientName,
      projectId: context.projectId,
      projectName: context.projectName,
      stageName,
      amount: context.amount || undefined,
      paymentStatus: context.status || undefined,
      dueDate: context.date || undefined,
      subject,
      to: to || [emailTo, smsTo].filter(Boolean).join(' · ') || '—',
      channels,
      attempts,
      outcome,
      delivery,
      body,
      sentAt: new Date(),
    });

    return serializeLog(log.toObject() as never);
  }

  private async ensureTemplates(organizationId: string) {
    const existing = await MessageTemplateModel.countDocuments({ organizationId });
    if (existing > 0) return;
    try {
      await MessageTemplateModel.insertMany(
        DEFAULT_TEMPLATES.map((template) => ({ ...template, organizationId })),
        { ordered: false },
      );
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code !== 11000) throw error;
    }
  }
}
