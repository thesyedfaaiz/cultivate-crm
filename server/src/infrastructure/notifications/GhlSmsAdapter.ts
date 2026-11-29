import { env } from '../../config/env.js';
import type { EmailMessage, NotificationPort, SmsMessage } from './NotificationPort.js';

const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';

/**
 * Sends SMS through GoHighLevel Conversations API (Private Integration token).
 * Email methods are no-ops — pair with Smtp/Console via CompositeNotificationAdapter.
 */
export class GhlSmsAdapter implements NotificationPort {
  canDeliverEmail() {
    return false;
  }

  canDeliverSms() {
    return Boolean(env.GHL_API_KEY && env.GHL_LOCATION_ID && env.GHL_SMS_FROM);
  }

  async sendEmail(_message: EmailMessage) {
    throw new Error('GhlSmsAdapter does not send email');
  }

  async sendSms(message: SmsMessage) {
    if (!this.canDeliverSms()) {
      throw new Error('GHL SMS is not configured (GHL_API_KEY, GHL_LOCATION_ID, GHL_SMS_FROM)');
    }

    const toNumber = normalizeE164(message.to);
    if (!toNumber) {
      throw new Error(`Invalid SMS phone number: ${message.to}`);
    }

    const contactId = await this.upsertContact(toNumber);
    const body = {
      type: 'SMS',
      contactId,
      message: message.body.slice(0, 1600),
      fromNumber: normalizeE164(env.GHL_SMS_FROM) || env.GHL_SMS_FROM,
      toNumber,
    };

    const response = await fetch(`${GHL_BASE}/conversations/messages`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const detail = await safeText(response);
      throw new Error(`GHL SMS failed (${response.status}): ${detail || response.statusText}`);
    }
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${env.GHL_API_KEY}`,
      Version: GHL_VERSION,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
  }

  private async upsertContact(phone: string): Promise<string> {
    const response = await fetch(`${GHL_BASE}/contacts/upsert`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        locationId: env.GHL_LOCATION_ID,
        phone,
        source: 'Cultivate CRM',
      }),
    });

    if (!response.ok) {
      const detail = await safeText(response);
      throw new Error(`GHL contact upsert failed (${response.status}): ${detail || response.statusText}`);
    }

    const payload = (await response.json()) as {
      contact?: { id?: string };
      id?: string;
    };
    const contactId = payload.contact?.id || payload.id;
    if (!contactId) {
      throw new Error('GHL contact upsert returned no contact id');
    }
    return contactId;
  }
}

/** Best-effort US/international normalize to +digits. */
export function normalizeE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return `+${digits}`;
}

async function safeText(response: Response) {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '';
  }
}
