import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { ClientModel } from '../infrastructure/ClientModel.js';
import { MessageLogModel } from '../../communications/infrastructure/MessageLogModel.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import { env } from '../../../config/env.js';
import {
  birthdayMatchesToday,
  calendarDayKeyInTimeZone,
} from '../domain/birthday.js';

/**
 * Sends the client-birthday template (SMS when enabled) once per client per
 * calendar day in the organization timezone.
 */
export class ClientBirthdayWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly communications: CommunicationService) {}

  start() {
    if (this.timer) return;
    const intervalMs = env.PAYMENT_REMINDER_INTERVAL_MS;
    if (intervalMs <= 0) {
      console.log('Client birthday worker disabled (PAYMENT_REMINDER_INTERVAL_MS=0)');
      return;
    }
    console.log(`Client birthday worker every ${Math.round(intervalMs / 60000)} min`);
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
      if (result.sent > 0) {
        console.log(`Client birthday messages: sent=${result.sent}`);
      }
    } catch (error) {
      console.error('Client birthday worker failed', error);
    } finally {
      this.running = false;
    }
  }

  async runOnce() {
    const now = new Date();
    const orgs = await OrganizationModel.find({ status: 'active' }).select('_id name timezone').lean();
    let sent = 0;

    for (const org of orgs) {
      const timeZone = org.timezone?.trim() || 'America/Chicago';
      const dayKey = calendarDayKeyInTimeZone(now, timeZone);

      const clients = await ClientModel.find({
        organizationId: org._id,
        deletedAt: null,
        status: { $in: ['active', 'prospect'] },
        birthday: { $exists: true, $ne: null },
        phone: { $exists: true, $nin: [null, ''] },
      })
        .select('name phone birthday')
        .lean();

      for (const client of clients) {
        if (!client.birthday) continue;
        if (!birthdayMatchesToday(new Date(client.birthday), now, timeZone)) continue;

        const already = await MessageLogModel.exists({
          organizationId: org._id,
          templateKey: 'client-birthday',
          clientId: client._id,
          dueDate: dayKey,
        });
        if (already) continue;

        const log = await this.communications.notifyClient('client-birthday', {
          organizationId: String(org._id),
          clientId: String(client._id),
          projectName: org.name?.trim() || 'Cultivate',
          date: dayKey,
        });
        if (log) sent += 1;
      }
    }

    return { sent };
  }
}

export function createClientBirthdayWorker(communications: CommunicationService) {
  return new ClientBirthdayWorker(communications);
}