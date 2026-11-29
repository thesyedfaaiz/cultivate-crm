import { env } from '../../config/env.js';
import {
  getDocumentBrandById,
  type DocumentBrand,
  type DocumentBrandId,
} from '../../shared/documentBrand.js';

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
export function textToEmailHtml(text: string, linkColor = '#00641c'): string {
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
        `<a href="$1" style="color:${linkColor};text-decoration:underline;word-break:break-all;">$1</a>`,
      );
      return `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#152018;">${linked}</p>`;
    })
    .join('');
}

/** Primary action button for invite / reset / etc. */
export function emailCtaButton(label: string, url: string, brandId?: DocumentBrandId): string {
  const brand = getDocumentBrandById(brandId);
  const safeUrl = escapeHtml(url);
  const safeLabel = escapeHtml(label);
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;">
  <tr>
    <td align="center" bgcolor="${brand.primary}" style="border-radius:6px;">
      <a href="${safeUrl}"
         style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:6px;font-family:Segoe UI,Helvetica,Arial,sans-serif;">
        ${safeLabel}
      </a>
    </td>
  </tr>
</table>
<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#6d7669;">
  Or copy this link:<br />
  <a href="${safeUrl}" style="color:${brand.link};word-break:break-all;">${safeUrl}</a>
</p>`.trim();
}

export interface EmailLayoutOptions {
  /** Inner HTML only (no full document). */
  bodyHtml: string;
  /** Optional eyebrow / heading above the body. */
  heading?: string;
  preheader?: string;
  brand?: DocumentBrand | DocumentBrandId;
}

function resolveBrand(brand?: DocumentBrand | DocumentBrandId): DocumentBrand {
  if (!brand) return getDocumentBrandById('cultivate');
  if (typeof brand === 'string') return getDocumentBrandById(brand);
  return brand;
}

/**
 * Shared shell for outbound CRM email. Brand pack switches Cultivate vs MS Global.
 * Contact line uses SMTP_REPLY_TO when set, else the brand contact email.
 */
export function wrapEmailHtml(options: EmailLayoutOptions): string {
  const brand = resolveBrand(options.brand);
  const appName = escapeHtml(brand.displayName);
  const shortName = escapeHtml(brand.shortName);
  const contact = (env.SMTP_REPLY_TO || brand.contactEmail || env.SUPPORT_EMAIL || '').trim();
  const siteUrl = brand.siteUrl;
  const siteLabel = escapeHtml(brand.siteLabel);
  const heading = options.heading ? escapeHtml(options.heading) : '';
  const preheader = escapeHtml(options.preheader || options.heading || '');
  const contactLine = contact
    ? `Questions? Contact <a href="mailto:${escapeHtml(contact)}" style="color:${brand.link};text-decoration:none;">${escapeHtml(contact)}</a>`
    : '';
  const siteLine = siteUrl
    ? `<a href="${escapeHtml(siteUrl)}" style="color:${brand.footerMuted};text-decoration:none;">${siteLabel}</a>`
    : '';

  const isDarkHeader = brand.id === 'ms_global';
  const headerBlock = isDarkHeader
    ? `<td style="padding:22px 28px 18px;background:${brand.headerBg};">
              <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:${brand.headerMuted};font-weight:600;margin-bottom:6px;">${shortName}</div>
              <div style="font-size:18px;font-weight:700;color:${brand.headerText};letter-spacing:0.02em;">${appName}</div>
              <div style="margin-top:8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${brand.headerMuted};">Los Angeles, CA · Since 2014</div>
            </td>`
    : `<td style="padding:22px 28px 14px;border-bottom:1px solid ${brand.cardBorder};background:${brand.headerBg};">
              <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${brand.headerMuted};font-weight:600;margin-bottom:6px;">${shortName}</div>
              <div style="font-size:18px;font-weight:700;color:${brand.headerText};letter-spacing:-0.01em;">${appName}</div>
            </td>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${appName}</title>
</head>
<body style="margin:0;padding:0;background:${brand.pageBg};font-family:Segoe UI,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${brand.pageBg};padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid ${brand.cardBorder};border-radius:10px;overflow:hidden;">
          <tr>
            ${headerBlock}
          </tr>
          <tr>
            <td style="height:3px;background:${brand.accentBar};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px;">
              ${heading ? `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:650;color:${brand.ink};">${heading}</h1>` : ''}
              ${options.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 26px;">
              <div style="border-top:1px solid ${brand.cardBorder};padding-top:18px;font-size:13px;line-height:1.55;color:${brand.muted};">
                ${contactLine ? `<div style="margin-bottom:6px;">${contactLine}</div>` : ''}
                ${siteLine ? `<div>${siteLine}</div>` : ''}
                <div style="margin-top:10px;font-size:12px;color:${brand.footerMuted};">Sent by ${shortName}</div>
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
  brand?: DocumentBrand | DocumentBrandId;
}): string {
  const brand = resolveBrand(input.brand);
  const bodyHtml = input.html?.trim() || textToEmailHtml(input.text, brand.link);
  return wrapEmailHtml({
    bodyHtml,
    heading: input.heading,
    preheader: input.preheader,
    brand,
  });
}
