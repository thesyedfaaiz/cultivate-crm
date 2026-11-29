import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { buildOutboundEmailHtml } from './emailLayout.js';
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
    const html = buildOutboundEmailHtml({
      text: message.text,
      html: message.html,
      heading: message.heading,
      preheader: message.preheader || message.subject,
      brand: message.brandId,
    });

    await this.transport.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      ...(env.SMTP_REPLY_TO ? { replyTo: env.SMTP_REPLY_TO } : {}),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html,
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
