import type { EmailMessage, NotificationPort, SmsMessage } from './NotificationPort.js';

/** Routes email and SMS to separate providers (e.g. SMTP + GHL). */
export class CompositeNotificationAdapter implements NotificationPort {
  constructor(
    private readonly email: NotificationPort,
    private readonly sms: NotificationPort,
  ) {}

  canDeliverEmail() {
    return this.email.canDeliverEmail();
  }

  canDeliverSms() {
    return this.sms.canDeliverSms();
  }

  sendEmail(message: EmailMessage) {
    return this.email.sendEmail(message);
  }

  sendSms(message: SmsMessage) {
    return this.sms.sendSms(message);
  }
}
