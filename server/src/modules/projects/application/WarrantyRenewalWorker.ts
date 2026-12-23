import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { ProjectModel } from '../infrastructure/ProjectModel.js';
import { MessageLogModel } from '../../communications/infrastructure/MessageLogModel.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import { env } from '../../../config/env.js';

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
 * Reminds clients when a completed project's warranty end date is within the
 * lookahead window (or already past).
 */
export class WarrantyRenewalWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly communications: CommunicationService) {}

  start() {
    if (this.timer) return;
    const intervalMs = env.WARRANTY_REMINDER_INTERVAL_MS;
    if (intervalMs <= 0) {
      console.log('Warranty reminder worker disabled (WARRANTY_REMINDER_INTERVAL_MS=0)');
      return;
    }
    console.log(`Warranty reminder worker every ${Math.round(intervalMs / 60000)} min`);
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
          `Warranty reminders: sent=${result.sent} considered=${result.considered} cooldown=${result.cooldown}`,
        );
      }
    } catch (error) {
      console.error('Warranty reminder worker failed', error);
    } finally {
      this.running = false;
    }
  }

  async runOnce() {
    const today = startOfDay(new Date());
    const windowEnd = addDays(today, env.WARRANTY_REMINDER_DAYS_AHEAD);
    const cooldownDays = env.WARRANTY_REMINDER_COOLDOWN_DAYS;
    const sinceCooldown = addDays(today, -cooldownDays);

    const orgs = await OrganizationModel.find({ status: 'active' }).select('_id').lean();
    let considered = 0;
    let sent = 0;
    let cooldown = 0;

    for (const org of orgs) {
      const projects = await ProjectModel.find({
        organizationId: org._id,
        deletedAt: null,
        status: 'done',
        'warranty.endDate': { $ne: null, $lte: windowEnd },
      })
        .select('_id title clientId projectManagerUserId warranty.endDate')
        .lean();

      for (const project of projects) {
        const endRaw = project.warranty?.endDate;
        if (!endRaw) continue;
        const endDate = startOfDay(new Date(endRaw));
        if (endDate > windowEnd) continue;

        considered += 1;
        const projectId = String(project._id);
        const recent = await MessageLogModel.exists({
          organizationId: org._id,
          templateKey: 'warranty-renewal',
          projectId: project._id,
          sentAt: { $gte: sinceCooldown },
        });
        if (recent) {
          cooldown += 1;
          continue;
        }

        const overdue = endDate < today;
        const status = overdue ? 'expired' : 'expiring soon';
        const date = formatDate(endDate);
        const projectName = project.title?.trim() || 'your project';

        const log = await this.communications.notifyClient('warranty-renewal', {
          organizationId: String(org._id),
          clientId: String(project.clientId),
          projectId,
          projectName,
          status,
          date,
        });

        try {
          const { ClientModel } = await import('../../clients/infrastructure/ClientModel.js');
          const client = await ClientModel.findById(project.clientId).select('name').lean();
          await this.communications.notifyStaff('staff-warranty-renewal', {
            organizationId: String(org._id),
            recipientMode: 'project',
            projectId,
            projectName,
            clientId: String(project.clientId),
            clientName: client?.name || 'Client',
            status,
            date,
            projectManagerUserId: project.projectManagerUserId
              ? String(project.projectManagerUserId)
              : null,
          });
        } catch (error) {
          console.error('[messages] staff-warranty-renewal failed', error);
        }

        if (log) sent += 1;
      }
    }

    return { considered, sent, cooldown };
  }
}

export function createWarrantyRenewalWorker(communications: CommunicationService) {
  return new WarrantyRenewalWorker(communications);
}