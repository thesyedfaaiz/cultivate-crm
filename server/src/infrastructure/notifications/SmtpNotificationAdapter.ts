import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { getDocumentBrandById, readBrandLogo } from '../../shared/documentBrand.js';
import { buildOutboundEmailHtml, MSG_BUILD_LOGO_CID } from './emailLayout.js';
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

    const logo =
      message.brandId === 'ms_global' ? readBrandLogo(getDocumentBrandById('ms_global')) : null;
    const attachments = [
      ...(message.attachments?.map((file) => ({
        filename: file.filename,
        content: file.content,
        contentType: file.contentType,
      })) ?? []),
      ...(logo
        ? [
            {
              filename: 'msg-build-logo.png',
              content: logo,
              contentType: 'image/png',
              cid: MSG_BUILD_LOGO_CID,
            },
          ]
        : []),
    ];

    await this.transport.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      ...(env.SMTP_REPLY_TO ? { replyTo: env.SMTP_REPLY_TO } : {}),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html,
      attachments,
    });
  }

  async sendSms(message: SmsMessage) {
    console.info('[sms] not delivered (Twilio not configured)', message.to, message.body);
  }
}
