import PDFDocument from 'pdfkit';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { QuoteService } from './QuoteService.js';

function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(value || 0);
}

function formatDate(value?: Date | string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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
            address?: {
              line1?: string;
              city?: string;
              state?: string;
              postalCode?: string;
            };
          })
        : null;

    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk as Buffer));

    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    const forest = '#152f12';
    const muted = '#6d7669';
    const gold = '#9d7f30';

    doc.fillColor(forest).fontSize(22).font('Helvetica-Bold').text(org?.name || 'Cultivate CRM');
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor(muted)
      .text('Maintenance & Preservation');
    if (org?.primaryEmail || org?.primaryPhone) {
      doc.text([org.primaryEmail, org.primaryPhone].filter(Boolean).join(' · '));
    }

    doc.moveDown(1.2);
    doc.fillColor(gold).fontSize(12).font('Helvetica-Bold').text('QUOTATION');
    doc
      .fillColor(forest)
      .fontSize(11)
      .font('Helvetica')
      .text(`Quote ${quote.quoteNumber}`)
      .text(`Date: ${formatDate(quote.quoteDate)}`)
      .text(`Valid until: ${formatDate(quote.validUntil)}`);

    doc.moveDown(0.8);
    doc.fillColor(muted).fontSize(9).text('PREPARED FOR');
    doc.fillColor(forest).fontSize(12).font('Helvetica-Bold').text(client?.name || 'Client');
    doc.font('Helvetica').fontSize(10).fillColor(muted);
    if (client?.email) doc.text(client.email);
    if (client?.phone) doc.text(client.phone);
    const address = [
      client?.address?.line1,
      [client?.address?.city, client?.address?.state, client?.address?.postalCode]
        .filter(Boolean)
        .join(', '),
    ]
      .filter(Boolean)
      .join('\n');
    if (address) doc.text(address);

    doc.moveDown(0.8);
    doc.fillColor(forest).font('Helvetica-Bold').fontSize(12).text(quote.title);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor(muted)
      .text(`Project type: ${String(quote.projectType).replace(/_/g, ' ')}`);

    doc.moveDown(1);
    const tableTop = doc.y;
    const colService = 50;
    const colScope = 220;
    const colQty = 390;
    const colPrice = 450;
    const colTotal = 510;

    doc.fillColor(forest).font('Helvetica-Bold').fontSize(9);
    doc.text('Service', colService, tableTop, { width: 160 });
    doc.text('Scope', colScope, tableTop, { width: 160 });
    doc.text('Qty', colQty, tableTop, { width: 50 });
    doc.text('Price', colPrice, tableTop, { width: 55 });
    doc.text('Total', colTotal, tableTop, { width: 55, align: 'right' });
    doc
      .moveTo(50, tableTop + 14)
      .lineTo(560, tableTop + 14)
      .strokeColor('#e6ddd0')
      .stroke();

    let y = tableTop + 22;
    doc.font('Helvetica').fontSize(9).fillColor('#152018');

    for (const line of quote.lines ?? []) {
      const rowHeight = Math.max(
        28,
        doc.heightOfString(line.clientLabel || line.name, { width: 160 }) + 8,
        doc.heightOfString(line.clientScope || line.description || '', { width: 160 }) + 8,
      );
      if (y + rowHeight > 700) {
        doc.addPage();
        y = 50;
      }
      doc.text(line.clientLabel || line.name, colService, y, { width: 160 });
      doc.fillColor(muted).text(line.clientScope || line.description || '—', colScope, y, {
        width: 160,
      });
      doc.fillColor('#152018').text(`${line.quantity} ${line.unit}`, colQty, y, { width: 50 });
      doc.text(money(line.unitSell, currency), colPrice, y, { width: 55 });
      doc.text(money(line.lineSell, currency), colTotal, y, { width: 55, align: 'right' });
      y += rowHeight;
      doc
        .moveTo(50, y - 4)
        .lineTo(560, y - 4)
        .strokeColor('#f0e4d4')
        .stroke();
    }

    y += 10;
    const totalsX = 360;
    doc.font('Helvetica').fontSize(10).fillColor(muted);
    doc.text('Subtotal', totalsX, y, { width: 100 });
    doc.fillColor(forest).text(money(quote.subtotal, currency), 460, y, {
      width: 100,
      align: 'right',
    });
    y += 16;
    if ((quote.totalDiscount || 0) > 0) {
      doc.fillColor(muted).text('Discount', totalsX, y, { width: 100 });
      doc.fillColor(forest).text(`-${money(quote.totalDiscount, currency)}`, 460, y, {
        width: 100,
        align: 'right',
      });
      y += 16;
    }
    doc.fillColor(muted).text(`Tax (${quote.taxPercent || 0}%)`, totalsX, y, { width: 100 });
    doc.fillColor(forest).text(money(quote.taxAmount, currency), 460, y, {
      width: 100,
      align: 'right',
    });
    y += 18;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(forest).text('Grand total', totalsX, y, {
      width: 100,
    });
    doc.text(money(quote.grandTotal, currency), 460, y, { width: 100, align: 'right' });

    y += 36;
    if (quote.notes) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor(forest).text('Notes', 50, y);
      y += 14;
      doc.font('Helvetica').fontSize(9).fillColor(muted).text(quote.notes, 50, y, { width: 500 });
      y = doc.y + 12;
    }
    if (quote.terms) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor(forest).text('Terms', 50, y);
      y += 14;
      doc.font('Helvetica').fontSize(9).fillColor(muted).text(quote.terms, 50, y, { width: 500 });
    }

    doc.moveDown(2);
    doc
      .fontSize(8)
      .fillColor(muted)
      .text(
        'This quotation shows services, scope and price only. Internal costs, materials, vendors and margins are not included.',
        50,
        doc.page.height - 60,
        { width: 500, align: 'center' },
      );

    doc.end();
    return done;
  }
}
