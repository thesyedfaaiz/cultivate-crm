export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  /** Inner HTML only; the shared layout wraps every outbound message. */
  html?: string;
  /** Optional heading shown inside the shared template. */
  heading?: string;
  preheader?: string;
  /** Client-doc brand: outdoor → cultivate, inspection/construction → ms_global. */
  brandId?: 'cultivate' | 'ms_global';
  attachments?: EmailAttachment[];
}

export interface SmsMessage {
  to: string;
  body: string;
}

export interface NotificationPort {
  canDeliverEmail(): boolean;
  /** True when a real SMS provider (e.g. Twilio) is configured. */
  canDeliverSms(): boolean;
  sendEmail(message: EmailMessage): Promise<void>;
  sendSms(message: SmsMessage): Promise<void>;
}

/** Local adapter — logs only. Swap for SES/Twilio without touching use cases. */
export class ConsoleNotificationAdapter implements NotificationPort {
  canDeliverEmail() {
    return false;
  }

  canDeliverSms() {
    return false;
  }

  async sendEmail(message: EmailMessage) {
    const files = message.attachments?.map((file) => file.filename).join(', ');
    console.info('[email]', message.to, message.subject, message.text, files ?? '');
  }

  async sendSms(message: SmsMessage) {
    console.info('[sms]', message.to, message.body);
  }
}
