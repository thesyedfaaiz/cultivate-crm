import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import type { EmailMessage, NotificationPort, SmsMessage } from './NotificationPort.js';

export class SmtpNotificationAdapter implements NotificationPort {
  private readonly transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  canDeliverEmail() {
    return true;
  }

  canDeliverSms() {
    return false;
  }

  async sendEmail(message: EmailMessage) {
    await this.transport.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments?.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
      })),
    });
  }

  async sendSms(message: SmsMessage) {
    console.info('[sms] not delivered (Twilio not configured)', message.to, message.body);
  }
}
