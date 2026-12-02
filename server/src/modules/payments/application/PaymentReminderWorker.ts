import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { PaymentModel } from '../infrastructure/PaymentModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { MessageLogModel } from '../../communications/infrastructure/MessageLogModel.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import { env } from '../../../config/env.js';

function money(amount: number) {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(date: Date) {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Sends enabled payment-reminder templates for contracts with an outstanding
 * balance whose due date has arrived. Due date = endDate, else startDate +
 * PAYMENT_REMINDER_DAYS_AFTER_START (default 30).
 */
export class PaymentReminderWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly communications: CommunicationService) {}

  start() {
    if (this.timer) return;
    const intervalMs = env.PAYMENT_REMINDER_INTERVAL_MS;
    if (intervalMs <= 0) {
      console.log('Payment reminder worker disabled (PAYMENT_REMINDER_INTERVAL_MS=0)');
      return;
    }
    console.log(`Payment reminder worker every ${Math.round(intervalMs / 60000)} min`);
    void this.tick();
    this.timer = setInterval(() => void this.tick(), intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.runOnce();
      if (result.sent > 0 || result.considered > 0) {
        console.log(
          `Payment reminders: sent=${result.sent} considered=${result.considered} cooldown=${result.cooldown}`,
        );
      }
    } catch (error) {
      console.error('Payment reminder worker failed', error);
    } finally {
      this.running = false;
    }
  }

  async runOnce() {
    const today = startOfDay(new Date());
    const cooldownDays = env.PAYMENT_REMINDER_COOLDOWN_DAYS;
    const daysAfterStart = env.PAYMENT_REMINDER_DAYS_AFTER_START;
    const orgs = await OrganizationModel.find({ status: 'active' }).select('_id name').lean();

    let considered = 0;
    let sent = 0;
    let cooldown = 0;

    for (const org of orgs) {
      const contracts = await ContractModel.find({
        organizationId: org._id,
        deletedAt: null,
        status: { $in: ['signed', 'active'] },
      })
        .select('clientId title currentValue startDate endDate createdAt contractNumber')
        .lean();

      for (const contract of contracts) {
        const paidRows = await PaymentModel.aggregate<{ received: number }>([
          {
            $match: {
              organizationId: org._id,
              contractId: contract._id,
              deletedAt: null,
            },
          },
          { $group: { _id: null, received: { $sum: '$amount' } } },
        ]);
        const received = paidRows[0]?.received ?? 0;
        const balance = Math.max(0, Number(contract.currentValue || 0) - received);
        if (balance < 0.01) continue;

        const dueDate = contract.endDate
          ? startOfDay(new Date(contract.endDate))
          : addDays(
              startOfDay(new Date(contract.startDate || contract.createdAt || Date.now())),
              daysAfterStart,
            );
        if (dueDate > today) continue;

        considered += 1;
        const since = addDays(today, -cooldownDays);
        const recent = await MessageLogModel.exists({
          organizationId: org._id,
          templateKey: 'payment-reminder',
          clientId: contract.clientId,
          sentAt: { $gte: since },
          $or: [
            { projectName: contract.title },
            { body: { $regex: contract.contractNumber, $options: 'i' } },
          ],
        });
        if (recent) {
          cooldown += 1;
          continue;
        }

        const project = await ProjectModel.findOne({
          organizationId: org._id,
          contractId: contract._id,
          deletedAt: null,
        })
          .select('_id title projectManagerUserId siteSupervisorUserId')
          .lean();

        const overdue = dueDate < today;
        const projectName = project?.title || contract.title || contract.contractNumber;
        const amount = money(balance);
        const status = overdue ? 'overdue' : 'due';
        const date = formatDate(dueDate);
        const log = await this.communications.notifyClient('payment-reminder', {
          organizationId: String(org._id),
          clientId: String(contract.clientId),
          projectId: project ? String(project._id) : undefined,
          projectName,
          amount,
          status,
          date,
        });
        try {
          const ClientModel = (await import('../../clients/infrastructure/ClientModel.js'))
            .ClientModel;
          const client = await ClientModel.findById(contract.clientId).select('name').lean();
          await this.communications.notifyStaff('staff-payment-due', {
            organizationId: String(org._id),
            recipientMode: 'project',
            projectId: project ? String(project._id) : undefined,
            projectName,
            clientId: String(contract.clientId),
            clientName: client?.name || 'Client',
            amount,
            status,
            date,
            projectManagerUserId: project?.projectManagerUserId
              ? String(project.projectManagerUserId)
              : null,
            siteSupervisorUserId: project?.siteSupervisorUserId
              ? String(project.siteSupervisorUserId)
              : null,
          });
        } catch (error) {
          console.error('[messages] staff-payment-due failed', error);
        }
        if (log) sent += 1;
      }
    }

    return { considered, sent, cooldown };
  }
}

export function createPaymentReminderWorker(communications: CommunicationService) {
  return new PaymentReminderWorker(communications);
}
