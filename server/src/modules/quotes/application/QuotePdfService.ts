import PDFDocument from 'pdfkit';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { clientFacingScope } from '../domain/clientFacingScope.js';
import { QuoteService } from './QuoteService.js';
import { formatWorkLabel } from '../../../shared/workCatalog.js';
import { formatPhone } from '../../../shared/phone.js';
import {
  getDocumentBrand,
  readBrandLogo,
  type DocumentBrand,
} from '../../../shared/documentBrand.js';

export { clientFacingScope } from '../domain/clientFacingScope.js';

const LEFT = 50;
const RIGHT = 562;
const WIDTH = RIGHT - LEFT;
const BOTTOM = 726;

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
  /** Included work under the line name. Printed only when a subcontractor prices the line. */
  inclusions?: string[];
}

export interface ClientQuotePdfInput {
  brand: DocumentBrand;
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
  logo?: Buffer | null;
}

function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0);
}

function formatDate(value?: Date | string | null) {
  if (!value) return '-';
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

function termLines(notes?: string | null, terms?: string | null) {
  const raw = [terms, notes].filter((item): item is string => Boolean(item?.trim())).join('\n');
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-–]+/, '').trim())
    .filter(Boolean);
}

export function renderClientQuotePdf(input: ClientQuotePdfInput): Promise<Buffer> {
  const brand = input.brand;
  const doc = new PDFDocument({ margin: 0, size: 'LETTER' });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk) => chunks.push(chunk as Buffer));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  let y = 36;

  const drawFooter = () => {
    const lineY = doc.page.height - 56;
    doc
      .save()
      .moveTo(LEFT, lineY)
      .lineTo(RIGHT, lineY)
      .strokeColor(brand.accentBar)
      .lineWidth(1.6)
      .stroke()
      .restore();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(brand.muted)
      .text(`${input.companyName}   •   Thank you for your business`, LEFT, lineY + 6, {
        width: WIDTH,
        align: 'center',
        lineBreak: false,
      });
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(brand.muted)
      .text(
        'This is a computer-generated invoice and does not require a signature.',
        LEFT,
        lineY + 18,
        {
          width: WIDTH,
          align: 'center',
          lineBreak: false,
        },
      );
  };

  const nextPage = () => {
    doc.addPage();
    paintPage();
    drawFooter();
    y = 46;
  };

  const ensure = (height: number) => {
    if (y + height > BOTTOM) nextPage();
  };

  const paintPage = () => {
    if (brand.id !== 'ms_global') return;
    doc.save();
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(brand.pageBg);
    doc.restore();
  };

  paintPage();
  drawFooter();

  // MSG Build's wordmark is wide and dark, so it sits on the cream page. Cultivate's mark is squarer.
  const wideMark = brand.id === 'ms_global';
  let drewLogo = false;
  if (input.logo) {
    try {
      doc.image(input.logo, LEFT, wideMark ? y + 6 : y + 14, {
        fit: wideMark ? [250, 40] : [148, 58],
      });
      drewLogo = true;
    } catch {
      drewLogo = false;
    }
  }
  if (!drewLogo) {
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(brand.primary)
      .text(input.companyName, LEFT + 12, y + 32, {
        width: 144,
        align: 'center',
      });
  }

  const metaX = 330;
  const metaW = RIGHT - metaX;
  doc.font('Helvetica-Bold').fontSize(26).fillColor(brand.primary).text('QUOTATION', metaX, y + 2, {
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
      .fillColor(brand.muted)
      .text(line.text, metaX, metaY, { width: metaW, align: 'right', lineBreak: false });
    metaY += 14;
  }

  y = Math.max(y + (wideMark ? 58 : 98), metaY + 8);
  doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(brand.accentBar).lineWidth(2).stroke();
  y += 16;

  const leftX = LEFT;
  const rightX = 306;
  const colW = 230;
  let leftY = y;
  let rightY = y;

  // Party block: brand-colored label, ink name, muted detail lines.
  const writeParty = (
    label: string,
    name: string,
    lines: string[],
    x: number,
    startY: number,
  ) => {
    let cursor = startY;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(brand.primary).text(label, x, cursor, {
      width: colW,
      lineBreak: false,
    });
    cursor += 14;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(brand.ink).text(name, x, cursor, {
      width: colW,
    });
    cursor = doc.y + 3;
    doc.font('Helvetica').fontSize(9).fillColor(brand.muted);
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
    doc.roundedRect(LEFT, y, WIDTH, 24, 2).fill(brand.primaryDark);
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
      doc.font('Helvetica-Bold').fontSize(11).fillColor(brand.primaryDark).text(input.title, LEFT, titleY, {
        width: workText ? WIDTH * 0.55 : WIDTH,
        lineBreak: false,
      });
    }
    if (workText) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor(brand.muted)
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
    const inclusions = (line.inclusions ?? []).map((item) => item.trim()).filter(Boolean);
    doc.font('Helvetica').fontSize(9.5);
    const nameH = doc.heightOfString(line.name || '-', { width: 128 });
    const scopeH = doc.heightOfString(line.scope || '-', { width: 210 });
    doc.font('Helvetica').fontSize(8.5);
    const bulletsH = inclusions.reduce(
      (sum, item) => sum + doc.heightOfString(`•  ${item}`, { width: 346 }) + 2,
      inclusions.length ? 4 : 0,
    );
    const rowH = Math.max(18, nameH, scopeH) + bulletsH + 8;
    if (y + rowH > BOTTOM) {
      nextPage();
      drawTableHeader();
    }
    if (index % 2 === 1) {
      doc.rect(LEFT, y, WIDTH, rowH).fill(brand.row);
    }
    const textY = y + 4;
    doc.font('Helvetica').fontSize(9.5).fillColor(brand.ink);
    doc.text(String(index + 1), LEFT + 12, textY, { width: 20, lineBreak: false });
    doc.text(line.name || '-', LEFT + 40, textY, { width: 128 });
    doc.text(line.scope || '-', LEFT + 176, textY, { width: 210 });
    doc.text(money(line.amount, input.currency), LEFT + 400, textY, {
      width: 100,
      align: 'right',
      lineBreak: false,
    });
    if (inclusions.length) {
      let bulletY = textY + Math.max(nameH, scopeH) + 3;
      doc.font('Helvetica').fontSize(8.5).fillColor(brand.muted);
      for (const item of inclusions) {
        doc.text(`•  ${item}`, LEFT + 40, bulletY, { width: 346 });
        bulletY = doc.y + 2;
      }
    }
    y += rowH;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(brand.hair).lineWidth(0.5).stroke();
  });

  y += 10;
  const drawTotal = (label: string, value: string, bold = false) => {
    ensure(18);
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 11 : 10)
      .fillColor(bold ? brand.primaryDark : brand.muted)
      .text(label, 390, y, { width: 70, align: 'right', lineBreak: false });
    doc
      .fillColor(bold ? brand.primaryDark : brand.ink)
      .text(value, 468, y, { width: 94, align: 'right', lineBreak: false });
    y += bold ? 18 : 16;
  };

  drawTotal('Subtotal', money(input.subtotal, input.currency));
  const discount = Number(input.discountAmount || 0);
  if (discount > 0) {
    // ASCII hyphen only — Helvetica has no Unicode minus (−), which rendered as " in PDFs.
    drawTotal('Discount', `- ${money(discount, input.currency)}`);
  }
  drawTotal(`Tax (${input.taxPercent}%)`, money(input.taxAmount, input.currency));
  ensure(28);
  doc.moveTo(360, y).lineTo(RIGHT, y).strokeColor(brand.primary).lineWidth(1.2).stroke();
  y += 6;
  doc.rect(360, y - 2, RIGHT - 360, 22).fill(brand.row);
  drawTotal('Total', money(input.grandTotal, input.currency), true);

  if (input.terms.length) {
    y += 12;
    ensure(28);
    doc.font('Helvetica-Bold').fontSize(10).fillColor(brand.primary).text('Terms and Condition', LEFT, y, {
      width: WIDTH,
    });
    y = doc.y + 6;
    doc.font('Helvetica').fontSize(9).fillColor(brand.muted);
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
    const brand = getDocumentBrand(quote.workType);
    const client =
      quote.clientId && typeof quote.clientId === 'object'
        ? (quote.clientId as {
            name?: string;
            email?: string;
            phone?: string;
            address?: AddressBits;
          })
        : null;
    const location =
      quote.locationId && typeof quote.locationId === 'object'
        ? (quote.locationId as {
            name?: string;
            address?: AddressBits;
          })
        : null;

    const clientLines = [
      ...addressLines(client?.address),
      formatPhone(client?.phone),
      client?.email,
    ].filter(
      (line): line is string => Boolean(line?.trim()),
    );

    // FROM uses the branch address for Cultivate, and the MSG Build public lines otherwise.
    const companyLines =
      brand.id === 'cultivate'
        ? [
            ...addressLines(location?.address),
            'Outdoor living services',
            brand.contactEmail,
            brand.siteLabel,
          ].filter((line): line is string => Boolean(line?.trim()))
        : brand.companyLines;

    const lines = (quote.lines ?? []).map((line) => ({
      name: line.clientLabel || line.name,
      scope: clientFacingScope(line),
      amount: Number(line.lineSell || 0),
      inclusions: line.partnerId
        ? (line.inclusions ?? []).map((item) => item.trim()).filter(Boolean)
        : [],
    }));
    const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
    const discountAmount = Number(quote.totalDiscount || 0);

    return renderClientQuotePdf({
      brand,
      companyName: brand.displayName,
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
      logo: readBrandLogo(brand),
    });
  }
}
