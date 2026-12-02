import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { PaymentModel } from '../../payments/infrastructure/PaymentModel.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { ProjectModel } from '../infrastructure/ProjectModel.js';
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

function dayKey(date: Date) {
  return startOfDay(date).toISOString().slice(0, 10);
}

/**
 * Daily staff alerts for schedule risk (open stage past plannedDueDate) and
 * money risk (overpaid vs contract value, or overdue outstanding balance).
 */
export class ProjectRiskAlertWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly communications: CommunicationService) {}

  start() {
    if (this.timer) return;
    const intervalMs = env.PAYMENT_REMINDER_INTERVAL_MS;
    if (intervalMs <= 0) {
      console.log('Project risk alert worker disabled (PAYMENT_REMINDER_INTERVAL_MS=0)');
      return;
    }
    console.log(`Project risk alert worker every ${Math.round(intervalMs / 60000)} min`);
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
      if (result.schedule > 0 || result.money > 0) {
        console.log(
          `Project risk alerts: schedule=${result.schedule} money=${result.money}`,
        );
      }
    } catch (error) {
      console.error('Project risk alert worker failed', error);
    } finally {
      this.running = false;
    }
  }

  async runOnce() {
    const today = startOfDay(new Date());
    const key = dayKey(today);
    const daysAfterStart = env.PAYMENT_REMINDER_DAYS_AFTER_START;
    const orgs = await OrganizationModel.find({ status: 'active' }).select('_id').lean();

    let schedule = 0;
    let moneySent = 0;

    for (const org of orgs) {
      const orgId = String(org._id);
      const projects = (await ProjectModel.find({
        organizationId: org._id,
        deletedAt: null,
        status: { $ne: 'done' },
      })
        .select(
          'title clientId contractId projectManagerUserId siteSupervisorUserId budget services',
        )
        .lean()) as Array<{
        _id: { toString(): string };
        title?: string;
        clientId: { toString(): string };
        contractId: { toString(): string };
        projectManagerUserId?: { toString(): string } | null;
        siteSupervisorUserId?: { toString(): string } | null;
        budget?: number;
        services?: Array<{
          stages?: Array<{
            name: string;
            status?: string;
            plannedDueDate?: Date | string;
            dueDate?: Date | string;
          }>;
        }>;
      }>;

      for (const project of projects) {
        const projectId = String(project._id);
        const client = await ClientModel.findById(project.clientId).select('name').lean();
        const clientName = client?.name || 'Client';
        const baseStaff = {
          organizationId: orgId,
          recipientMode: 'project' as const,
          projectId,
          projectName: project.title || projectId,
          clientId: String(project.clientId),
          clientName,
          projectManagerUserId: project.projectManagerUserId
            ? String(project.projectManagerUserId)
            : null,
          siteSupervisorUserId: project.siteSupervisorUserId
            ? String(project.siteSupervisorUserId)
            : null,
        };

        const overdueStages = (project.services ?? []).flatMap((service) =>
          (service.stages ?? [])
            .filter((stage) => {
              if (stage.status === 'done') return false;
              const planned = stage.plannedDueDate || stage.dueDate;
              if (!planned) return false;
              return startOfDay(new Date(planned)) < today;
            })
            .map((stage) => ({
              name: stage.name,
              planned: startOfDay(new Date(stage.plannedDueDate || stage.dueDate!)),
            })),
        );

        if (overdueStages.length > 0) {
          const claimed = await this.communications.claimDailyStaffAlert({
            organizationId: orgId,
            templateKey: 'staff-project-risk-schedule',
            projectId,
            dayKey: key,
          });
          if (claimed) {
            const first = overdueStages[0]!;
            await this.communications.notifyStaff('staff-project-risk-schedule', {
              ...baseStaff,
              stageName:
                overdueStages.length === 1
                  ? first.name
                  : `${first.name} (+${overdueStages.length - 1} more)`,
              date: formatDate(first.planned),
              status: 'past due',
            });
            schedule += 1;
          }
        }

        const contract = await ContractModel.findOne({
          _id: project.contractId,
          organizationId: org._id,
          deletedAt: null,
        })
          .select('currentValue startDate endDate createdAt contractNumber title status')
          .lean();
        if (!contract) continue;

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
        const value = Number(contract.currentValue || project.budget || 0);
        const balance = Math.max(0, value - received);
        const overpaid = received > value + 0.009;

        const dueDate = contract.endDate
          ? startOfDay(new Date(contract.endDate))
          : addDays(
              startOfDay(new Date(contract.startDate || contract.createdAt || Date.now())),
              daysAfterStart,
            );
        const overdueBalance = balance >= 0.01 && dueDate < today;

        if (!overpaid && !overdueBalance) continue;

        const claimedMoney = await this.communications.claimDailyStaffAlert({
          organizationId: orgId,
          templateKey: 'staff-project-risk-money',
          projectId,
          dayKey: key,
        });
        if (!claimedMoney) continue;

        await this.communications.notifyStaff('staff-project-risk-money', {
          ...baseStaff,
          amount: overpaid ? money(received - value) : money(balance),
          status: overpaid ? 'payments exceed contract value' : 'outstanding balance overdue',
          date: formatDate(dueDate),
        });
        moneySent += 1;
      }
    }

    return { schedule, money: moneySent };
  }
}

export function createProjectRiskAlertWorker(communications: CommunicationService) {
  return new ProjectRiskAlertWorker(communications);
}
