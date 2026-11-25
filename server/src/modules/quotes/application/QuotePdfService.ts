import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { QuoteService } from './QuoteService.js';
import { formatWorkLabel } from '../../../shared/workCatalog.js';

const GREEN = '#2e7d32';
const GREEN_DARK = '#1b5e20';
const GRAY = '#5f6368';
const INK = '#1a1a1a';
const ROW = '#e8f5e9';
const HAIR = '#dddddd';
const RULE = '#e4e4e4';

const LEFT = 50;
const RIGHT = 562;
const WIDTH = RIGHT - LEFT;
const BOTTOM = 736;

type AddressBits = {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

export interface ClientQuotePdfLine {
  name: string;
  scope: string;
  amount: number;
}

export interface ClientQuotePdfInput {
  companyName: string;
  companyLines: string[];
  quoteNumber: string;
  quoteDate?: Date | string | null;
  validUntil?: Date | string | null;
  workLabel?: string;
  title?: string;
  clientName: string;
  clientLines: string[];
  lines: ClientQuotePdfLine[];
  subtotal: number;
  discountAmount?: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  terms: string[];
  currency: string;
  /** Company logo bytes. The company name is drawn when this is absent. */
  logo?: Buffer | null;
}

function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0);
}

function formatDate(value?: Date | string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function addressLines(address?: AddressBits | null) {
  if (!address) return [];
  const city = [address.city, address.state, address.postalCode].filter(Boolean).join(', ');
  const country =
    address.country && !['us', 'usa', 'united states'].includes(address.country.trim().toLowerCase())
      ? address.country
      : undefined;
  return [address.line1, address.line2, city, country].filter((line): line is string =>
    Boolean(line?.trim()),
  );
}

function readStoredLogo(organizationId: string, logoKey?: string | null) {
  if (!logoKey || logoKey.includes('..') || !logoKey.startsWith(`${organizationId}/`)) return null;
  const root = path.resolve(process.cwd(), 'uploads');
  const full = path.resolve(root, logoKey);
  const relative = path.relative(root, full);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full);
}

function termLines(notes?: string | null, terms?: string | null) {
  const raw = [terms, notes].filter((item): item is string => Boolean(item?.trim())).join('\n');
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-–]+/, '').trim())
    .filter(Boolean);
}

export function renderClientQuotePdf(input: ClientQuotePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 0, size: 'LETTER' });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk) => chunks.push(chunk as Buffer));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  let y = 36;

  const drawFooter = () => {
    const lineY = doc.page.height - 46;
    doc
      .save()
      .moveTo(LEFT, lineY)
      .lineTo(RIGHT, lineY)
      .strokeColor(GREEN)
      .lineWidth(1.6)
      .stroke()
      .restore();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(GRAY)
      .text(`${input.companyName}   •   Thank you for your business`, LEFT, lineY + 8, {
        width: WIDTH,
        align: 'center',
        lineBreak: false,
      });
  };

  const nextPage = () => {
    doc.addPage();
    drawFooter();
    y = 46;
  };

  const ensure = (height: number) => {
    if (y + height > BOTTOM) nextPage();
  };

  drawFooter();

  doc.roundedRect(LEFT, y, 168, 86, 2).lineWidth(0.7).strokeColor(RULE).stroke();
  let drewLogo = false;
  if (input.logo) {
    try {
      doc.image(input.logo, LEFT + 10, y + 14, { fit: [148, 58] });
      drewLogo = true;
    } catch {
      drewLogo = false;
    }
  }
  if (!drewLogo) {
    doc.font('Helvetica-Bold').fontSize(12).fillColor(GREEN).text(input.companyName, LEFT + 12, y + 32, {
      width: 144,
      align: 'center',
    });
  }

  const metaX = 330;
  const metaW = RIGHT - metaX;
  doc.font('Helvetica-Bold').fontSize(26).fillColor(GREEN).text('QUOTATION', metaX, y + 2, {
    width: metaW,
    align: 'right',
  });
  const meta = [
    { text: `No. ${input.quoteNumber}`, bold: true },
    { text: `Date: ${formatDate(input.quoteDate)}`, bold: true },
    { text: `Valid until: ${formatDate(input.validUntil)}`, bold: false },
  ];
  let metaY = y + 36;
  for (const line of meta) {
    doc
      .font(line.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(10)
      .fillColor(GRAY)
      .text(line.text, metaX, metaY, { width: metaW, align: 'right', lineBreak: false });
    metaY += 14;
  }

  y = Math.max(y + 98, metaY + 8);
  doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(GREEN).lineWidth(2).stroke();
  y += 16;

  const leftX = LEFT;
  const rightX = 306;
  const colW = 230;
  let leftY = y;
  let rightY = y;

  const writeParty = (
    label: string,
    name: string,
    lines: string[],
    x: number,
    startY: number,
  ) => {
    let cursor = startY;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(GREEN).text(label, x, cursor, {
      width: colW,
      lineBreak: false,
    });
    cursor += 14;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(GREEN_DARK).text(name, x, cursor, {
      width: colW,
    });
    cursor = doc.y + 3;
    doc.font('Helvetica').fontSize(9).fillColor(GRAY);
    for (const line of lines) {
      doc.text(line, x, cursor, { width: colW });
      cursor = doc.y + 1;
    }
    return cursor;
  };

  leftY = writeParty('FROM', input.companyName, input.companyLines, leftX, leftY);
  rightY = writeParty('QUOTE FOR', input.clientName, input.clientLines, rightX, rightY);

  y = Math.max(leftY, rightY) + 18;

  const drawTableHeader = () => {
    ensure(28);
    doc.roundedRect(LEFT, y, WIDTH, 24, 2).fill(GREEN);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff');
    const textY = y + 7;
    doc.text('#', LEFT + 12, textY, { width: 20, lineBreak: false });
    doc.text('Stage / Phase', LEFT + 40, textY, { width: 130, lineBreak: false });
    doc.text('Scope', LEFT + 176, textY, { width: 220, lineBreak: false });
    doc.text('Amount', LEFT + 400, textY, { width: 100, align: 'right', lineBreak: false });
    y += 24;
  };

  if (input.title || input.workLabel) {
    ensure(22);
    const titleY = y;
    const workText = (input.workLabel || '').replace(/\s·\s/g, ' | ');
    if (input.title) {
      doc.font('Helvetica-Bold').fontSize(11).fillColor(GREEN_DARK).text(input.title, LEFT, titleY, {
        width: workText ? WIDTH * 0.55 : WIDTH,
        lineBreak: false,
      });
    }
    if (workText) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(GRAY)
        .text(workText, LEFT + WIDTH * 0.55, titleY + 1, {
          width: WIDTH * 0.45,
          align: 'right',
          lineBreak: false,
        });
    }
    y = titleY + 18;
  }

  drawTableHeader();

  input.lines.forEach((line, index) => {
    doc.font('Helvetica').fontSize(9.5);
    const nameH = doc.heightOfString(line.name || '—', { width: 128 });
    const scopeH = doc.heightOfString(line.scope || '—', { width: 210 });
    const rowH = Math.max(18, nameH, scopeH) + 8;
    if (y + rowH > BOTTOM) {
      nextPage();
      drawTableHeader();
    }
    if (index % 2 === 1) {
      doc.rect(LEFT, y, WIDTH, rowH).fill(ROW);
    }
    const textY = y + 4;
    doc.font('Helvetica').fontSize(9.5).fillColor(INK);
    doc.text(String(index + 1), LEFT + 12, textY, { width: 20, lineBreak: false });
    doc.text(line.name || '—', LEFT + 40, textY, { width: 128 });
    doc.text(line.scope || '—', LEFT + 176, textY, { width: 210 });
    doc.text(money(line.amount, input.currency), LEFT + 400, textY, {
      width: 100,
      align: 'right',
      lineBreak: false,
    });
    y += rowH;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(HAIR).lineWidth(0.5).stroke();
  });

  y += 10;
  const drawTotal = (label: string, value: string, bold = false) => {
    ensure(18);
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 11 : 10)
      .fillColor(bold ? GREEN_DARK : GRAY)
      .text(label, 390, y, { width: 70, align: 'right', lineBreak: false });
    doc
      .fillColor(bold ? GREEN_DARK : INK)
      .text(value, 468, y, { width: 94, align: 'right', lineBreak: false });
    y += bold ? 18 : 16;
  };

  drawTotal('Subtotal', money(input.subtotal, input.currency));
  const discount = Number(input.discountAmount || 0);
  if (discount > 0) {
    drawTotal('Discount', `− ${money(discount, input.currency)}`);
  }
  drawTotal(`Tax (${input.taxPercent}%)`, money(input.taxAmount, input.currency));
  ensure(28);
  doc.moveTo(360, y).lineTo(RIGHT, y).strokeColor(GREEN).lineWidth(1.2).stroke();
  y += 6;
  doc.rect(360, y - 2, RIGHT - 360, 22).fill(ROW);
  drawTotal('Total', money(input.grandTotal, input.currency), true);

  if (input.terms.length) {
    y += 12;
    ensure(28);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(GREEN).text('Scope & Terms', LEFT, y, {
      width: WIDTH,
    });
    y = doc.y + 6;
    doc.font('Helvetica').fontSize(9).fillColor(GRAY);
    for (const term of input.terms) {
      const height = doc.heightOfString(`•  ${term}`, { width: WIDTH - 8 });
      ensure(height + 4);
      doc.text(`•  ${term}`, LEFT, y, { width: WIDTH - 8 });
      y = doc.y + 3;
    }
  }

  doc.end();
  return done;
}

export class QuotePdfService {
  constructor(private readonly quoteService: QuoteService) {}

  async buildClientPdf(actor: TenantContext, quoteId: string): Promise<Buffer> {
    const quote = await this.quoteService.getById(actor, quoteId);
    const org = await OrganizationModel.findById(actor.organizationId).lean();
    const currency = org?.currency || 'USD';
    const client =
      quote.clientId && typeof quote.clientId === 'object'
        ? (quote.clientId as {
            name?: string;
            email?: string;
            phone?: string;
            address?: AddressBits;
          })
        : null;
    const companyLines = [
      ...addressLines(org?.address),
      org?.primaryPhone,
      org?.primaryEmail,
      org?.website,
    ].filter((line): line is string => Boolean(line?.trim()));

    const clientLines = [...addressLines(client?.address), client?.phone, client?.email].filter(
      (line): line is string => Boolean(line?.trim()),
    );

    const lines = (quote.lines ?? []).map((line) => ({
      name: line.clientLabel || line.name,
      scope: line.clientScope || line.description || '',
      amount: Number(line.lineSell || 0),
    }));
    const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
    const discountAmount = Number(quote.totalDiscount || 0);

    return renderClientQuotePdf({
      companyName: org?.name || 'Cultivate',
      companyLines,
      quoteNumber: quote.quoteNumber,
      quoteDate: quote.quoteDate,
      validUntil: quote.validUntil,
      workLabel: formatWorkLabel(quote.workType, quote.projectTypes),
      title: quote.title,
      clientName: client?.name || 'Client',
      clientLines,
      lines,
      subtotal,
      discountAmount,
      taxPercent: Number(quote.taxPercent || 0),
      taxAmount: Number(quote.taxAmount || 0),
      grandTotal: Number(quote.grandTotal || 0),
      terms: termLines(quote.notes, quote.terms),
      currency,
      logo: readStoredLogo(actor.organizationId, org?.logoKey),
    });
  }
}
