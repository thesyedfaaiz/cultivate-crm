import { env } from '../../config/env.js';

/** Escape user/content strings before inserting into HTML email. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Turn plain text into simple HTML paragraphs with linked URLs. */
export function textToEmailHtml(text: string): string {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (!blocks.length) return '<p></p>';

  return blocks
    .map((block) => {
      const withBreaks = escapeHtml(block).replace(/\n/g, '<br />');
      const linked = withBreaks.replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#00641c;text-decoration:underline;word-break:break-all;">$1</a>',
      );
      return `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#152018;">${linked}</p>`;
    })
    .join('');
}

/** Primary action button for invite / reset / etc. */
export function emailCtaButton(label: string, url: string): string {
  const safeUrl = escapeHtml(url);
  const safeLabel = escapeHtml(label);
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;">
  <tr>
    <td align="center" bgcolor="#00641c" style="border-radius:6px;">
      <a href="${safeUrl}"
         style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:6px;font-family:Segoe UI,Helvetica,Arial,sans-serif;">
        ${safeLabel}
      </a>
    </td>
  </tr>
</table>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#6d7669;">
  Or copy this link:<br />
  <a href="${safeUrl}" style="color:#00641c;word-break:break-all;">${safeUrl}</a>
</p>`.trim();
}

export interface EmailLayoutOptions {
  /** Inner HTML only (no full document). */
  bodyHtml: string;
  /** Optional eyebrow / heading above the body. */
  heading?: string;
  preheader?: string;
}

/**
 * Shared shell for every outbound CRM email — calm, branded, not ornate.
 * Contact line uses SMTP_REPLY_TO so the human mailbox stays configurable.
 */
export function wrapEmailHtml(options: EmailLayoutOptions): string {
  const appName = escapeHtml(env.APP_NAME || 'Cultivate CRM');
  const brand = 'Cultivate World';
  const contact = (env.SMTP_REPLY_TO || env.SUPPORT_EMAIL || '').trim();
  const appUrl = (env.CLIENT_ORIGIN || '').replace(/\/$/, '');
  const heading = options.heading ? escapeHtml(options.heading) : '';
  const preheader = escapeHtml(options.preheader || options.heading || '');
  const contactLine = contact
    ? `Questions? Contact <a href="mailto:${escapeHtml(contact)}" style="color:#00641c;text-decoration:none;">${escapeHtml(contact)}</a>`
    : '';
  const siteLine = appUrl
    ? `<a href="${escapeHtml(appUrl)}" style="color:#6d7669;text-decoration:none;">${escapeHtml(appUrl.replace(/^https?:\/\//, ''))}</a>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${appName}</title>
</head>
<body style="margin:0;padding:0;background:#eef2ee;font-family:Segoe UI,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef2ee;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #d7e0d6;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px 14px;border-bottom:1px solid #d7e0d6;">
              <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#5f6d5c;font-weight:600;margin-bottom:6px;">${brand}</div>
              <div style="font-size:18px;font-weight:700;color:#00641c;letter-spacing:-0.01em;">${appName}</div>
            </td>
          </tr>
          <tr>
            <td style="height:3px;background:#00641c;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px;">
              ${heading ? `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:650;color:#152018;">${heading}</h1>` : ''}
              ${options.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 26px;">
              <div style="border-top:1px solid #d7e0d6;padding-top:18px;font-size:13px;line-height:1.55;color:#6d7669;">
                ${contactLine ? `<div style="margin-bottom:6px;">${contactLine}</div>` : ''}
                ${siteLine ? `<div>${siteLine}</div>` : ''}
                <div style="margin-top:10px;font-size:12px;color:#8a958a;">Sent by ${brand}</div>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Build final HTML from optional html body or plain text. */
export function buildOutboundEmailHtml(input: {
  text: string;
  html?: string;
  heading?: string;
  preheader?: string;
}): string {
  const bodyHtml = input.html?.trim() || textToEmailHtml(input.text);
  return wrapEmailHtml({
    bodyHtml,
    heading: input.heading,
    preheader: input.preheader,
  });
}
