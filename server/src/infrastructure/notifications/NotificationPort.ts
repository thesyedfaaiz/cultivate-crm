export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SmsMessage {
  to: string;
  body: string;
}

export interface NotificationPort {
  sendEmail(message: EmailMessage): Promise<void>;
  sendSms(message: SmsMessage): Promise<void>;
}

/** Local adapter — logs only. Swap for SES/Twilio without touching use cases. */
export class ConsoleNotificationAdapter implements NotificationPort {
  async sendEmail(message: EmailMessage) {
    console.info('[email]', message.to, message.subject, message.text);
  }

  async sendSms(message: SmsMessage) {
    console.info('[sms]', message.to, message.body);
  }
}
