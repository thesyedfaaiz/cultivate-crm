import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { ServiceModel } from '../../catalog/infrastructure/ServiceModel.js';
import {
  computeQuoteTotals,
  type QuoteLineInput,
} from '../domain/quoteMath.js';
import { PROJECT_TYPES, QUOTE_STATUSES, QuoteModel } from '../infrastructure/QuoteModel.js';

const materialSchema = z.object({
  materialName: z.string().min(1),
  qtyPerUnit: z.number().min(0),
  materialUnit: z.string().optional(),
  wastagePercent: z.number().min(0).max(100).optional(),
  rate: z.number().min(0),
  vendorName: z.string().optional(),
});

const extraSchema = z.object({
  label: z.string().min(1),
  amount: z.number().min(0),
});

const lineSchema = z.object({
  kind: z.enum(['simple', 'material', 'stage', 'custom']),
  serviceId: z.string().optional(),
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  unit: z.string().max(20).optional(),
  quantity: z.number().min(0),
  unitCost: z.number().min(0).optional(),
  unitSell: z.number().min(0).optional(),
  labourCost: z.number().min(0).optional(),
  overheadPercent: z.number().min(0).max(100).optional(),
  materials: z.array(materialSchema).optional(),
  extras: z.array(extraSchema).optional(),
  discountType: z.enum(['none', 'percent', 'amount']).optional(),
  discountValue: z.number().min(0).optional(),
  marginMode: z.enum(['margin_percent', 'margin_amount', 'sell']).optional(),
  marginPercent: z.number().min(0).optional(),
  marginAmount: z.number().min(0).optional(),
  sellTotal: z.number().min(0).optional(),
});

export const upsertQuoteSchema = z.object({
  clientId: z.string().min(1),
  locationId: z.string().min(1),
  title: z.string().min(1).max(200),
  projectType: z.enum(PROJECT_TYPES).optional(),
  quoteDate: z.string().datetime().optional().or(z.string().optional()),
  validUntil: z.string().datetime().optional().or(z.string().optional()),
  taxPercent: z.number().min(0).max(100).optional(),
  notes: z.string().max(4000).optional(),
  terms: z.string().max(8000).optional(),
  lines: z.array(lineSchema).max(100),
  status: z.enum(['draft', 'pending_approval', 'approved', 'sent']).optional(),
});

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function parseDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw AppError.badRequest('Invalid date');
  return date;
}

export class QuoteService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  private async orgSettings(organizationId: string) {
    const org = await OrganizationModel.findById(organizationId).lean();
    if (!org) throw AppError.notFound('Organization not found');
    return {
      org,
      taxPercent: org.settings?.taxPercent ?? 8,
      overheadPercent: org.settings?.overheadPercent ?? 10,
      minMarginPercent: org.settings?.minMarginPercent ?? 30,
      quoteValidityDays: org.settings?.quoteValidityDays ?? 30,
      defaultPaymentTerms: org.settings?.defaultPaymentTerms ?? 'Net 30',
    };
  }

  private async nextQuoteNumber(organizationId: string) {
    const year = new Date().getFullYear();
    const prefix = `Q-${year}-`;
    const latest = await QuoteModel.findOne({
      organizationId,
      quoteNumber: { $regex: `^${prefix}` },
    })
      .sort({ quoteNumber: -1 })
      .select('quoteNumber')
      .lean();

    const next = latest?.quoteNumber
      ? Number(String(latest.quoteNumber).split('-').pop()) + 1
      : 1;
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  private locationFilter(actor: TenantContext, permissionKey: string, requestedLocationId?: string) {
    const grant = actor.permissions.get(permissionKey);
    if (!grant) throw AppError.forbidden(`Missing permission: ${permissionKey}`);

    if (grant.scope === 'organization') {
      return requestedLocationId
        ? { locationId: toObjectId(requestedLocationId, 'locationId') }
        : {};
    }

    if (grant.scope === 'location') {
      if (actor.locationIds.length === 0) {
        return requestedLocationId
          ? { locationId: toObjectId(requestedLocationId, 'locationId') }
          : {};
      }
      if (requestedLocationId) {
        if (!actor.locationIds.includes(requestedLocationId)) {
          throw AppError.forbidden('Outside assigned locations');
        }
        return { locationId: toObjectId(requestedLocationId, 'locationId') };
      }
      return {
        locationId: { $in: actor.locationIds.map((id) => toObjectId(id, 'locationId')) },
      };
    }

    return {};
  }

  private async assertClientAndLocation(
    actor: TenantContext,
    clientId: string,
    locationId: string,
    permissionKey: string,
  ) {
    const [client, location] = await Promise.all([
      ClientModel.findOne({
        _id: toObjectId(clientId, 'clientId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      }).lean(),
      LocationModel.findOne({
        _id: toObjectId(locationId, 'locationId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      }).lean(),
    ]);
    if (!client) throw AppError.badRequest('Client not found');
    if (!location) throw AppError.badRequest('Location not found');
    this.permissionResolver.assertResourceAccess(actor, permissionKey, { locationId });
    return { client, location };
  }

  private async hydrateLinesFromServices(
    organizationId: string,
    lines: z.infer<typeof lineSchema>[],
    defaultOverhead: number,
  ): Promise<QuoteLineInput[]> {
    const serviceIds = lines
      .map((line) => line.serviceId)
      .filter((id): id is string => Boolean(id));
    const services = serviceIds.length
      ? await ServiceModel.find({
          organizationId,
          _id: { $in: serviceIds.map((id) => toObjectId(id, 'serviceId')) },
          deletedAt: null,
        }).lean()
      : [];
    const byId = new Map(services.map((service) => [String(service._id), service]));

    return lines.map((line): QuoteLineInput => {
      const service = line.serviceId ? byId.get(line.serviceId) : undefined;
      if (line.kind === 'simple' && service) {
        return {
          ...line,
          name: line.name || service.name,
          unit: line.unit || service.unit,
          unitCost: line.unitCost ?? service.costPrice ?? 0,
          unitSell: line.unitSell ?? service.sellPrice ?? 0,
          description: line.description ?? service.description ?? undefined,
        };
      }
      if (line.kind === 'material' && service) {
        const materials =
          line.materials && line.materials.length
            ? line.materials
            : (service.recipe ?? []).map((item) => ({
                materialName: item.materialName,
                qtyPerUnit: item.qtyPerUnit,
                materialUnit: item.materialUnit ?? 'EA',
                wastagePercent: item.wastagePercent ?? 0,
                rate: item.manualCost ?? 0,
              }));
        return {
          ...line,
          name: line.name || service.name,
          unit: line.unit || service.unit,
          description: line.description ?? service.description ?? undefined,
          overheadPercent: line.overheadPercent ?? defaultOverhead,
          materials,
        };
      }
      return line;
    });
  }

  private buildPersistPayload(
    computed: ReturnType<typeof computeQuoteTotals>,
    input: z.infer<typeof upsertQuoteSchema>,
    actor: TenantContext,
    extras: { quoteNumber?: string; existingStatus?: string },
  ) {
    const status =
      (input.status as (typeof QUOTE_STATUSES)[number] | undefined) ??
      (computed.needsApproval && extras.existingStatus === 'draft'
        ? 'pending_approval'
        : (extras.existingStatus as (typeof QUOTE_STATUSES)[number] | undefined)) ??
      (computed.needsApproval ? 'pending_approval' : 'draft');

    return {
      organizationId: toObjectId(actor.organizationId, 'organizationId'),
      locationId: toObjectId(input.locationId, 'locationId'),
      clientId: toObjectId(input.clientId, 'clientId'),
      title: input.title,
      projectType: input.projectType ?? 'landscape',
      status: status as (typeof QUOTE_STATUSES)[number],
      quoteDate: parseDate(input.quoteDate) ?? new Date(),
      validUntil: parseDate(input.validUntil),
      notes: input.notes,
      terms: input.terms,
      taxPercent: computed.taxPercent,
      taxAmount: computed.taxAmount,
      subtotal: computed.subtotal,
      totalDiscount: computed.totalDiscount,
      totalCost: computed.totalCost,
      totalMargin: computed.totalMargin,
      averageMarginPercent: computed.averageMarginPercent,
      grandTotal: computed.grandTotal,
      needsApproval: computed.needsApproval,
      lines: computed.lines.map((line) => ({
        kind: line.kind,
        serviceId: line.serviceId,
        name: line.name,
        description: line.description,
        unit: line.unit,
        quantity: line.quantity,
        unitCost: line.unitCost,
        unitSell: line.unitSell,
        materials: line.materials,
        materialsCost: line.materialsCost,
        labourCost: line.labourCost,
        extras: line.extras,
        extrasTotal: line.extrasTotal,
        overheadPercent: line.overheadPercent,
        overheadAmount: line.overheadAmount,
        lineCost: line.lineCost,
        discountType: line.discountType,
        discountValue: line.discountValue,
        discountAmount: line.discountAmount,
        sellBeforeDiscount: line.sellBeforeDiscount,
        lineSell: line.lineSell,
        marginAmount: line.marginAmount,
        marginPercent: line.marginPercent,
        lowMargin: line.lowMargin,
        clientLabel: line.clientLabel,
        clientScope: line.clientScope,
      })),
      ...(extras.quoteNumber ? { quoteNumber: extras.quoteNumber } : {}),
    };
  }

  async list(
    actor: TenantContext,
    query: { clientId?: string; status?: string; q?: string; locationId?: string },
  ) {
    this.permissionResolver.requirePermission(actor, 'quotes.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...this.locationFilter(actor, 'quotes.view', query.locationId),
    };
    if (query.clientId) filter.clientId = toObjectId(query.clientId, 'clientId');
    if (query.status) filter.status = query.status;
    if (query.q?.trim()) {
      filter.$or = [
        { title: { $regex: query.q.trim(), $options: 'i' } },
        { quoteNumber: { $regex: query.q.trim(), $options: 'i' } },
      ];
    }

    return QuoteModel.find(filter)
      .populate('clientId', 'name email phone type')
      .populate('locationId', 'name code')
      .sort({ updatedAt: -1 })
      .lean();
  }

  async getById(actor: TenantContext, quoteId: string) {
    this.permissionResolver.requirePermission(actor, 'quotes.view');
    const quote = await QuoteModel.findOne({
      _id: toObjectId(quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name email phone type address')
      .populate('locationId', 'name code address')
      .lean();
    if (!quote) throw AppError.notFound('Quote not found');
    this.permissionResolver.assertResourceAccess(actor, 'quotes.view', {
      locationId: String(quote.locationId?._id ?? quote.locationId),
    });
    return quote;
  }

  async create(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'quotes.create');
    const input = upsertQuoteSchema.parse(raw);
    await this.assertClientAndLocation(actor, input.clientId, input.locationId, 'quotes.create');
    const settings = await this.orgSettings(actor.organizationId);
    const hydrated = await this.hydrateLinesFromServices(
      actor.organizationId,
      input.lines,
      settings.overheadPercent,
    );
    const taxPercent = input.taxPercent ?? settings.taxPercent;
    const computed = computeQuoteTotals(hydrated, {
      taxPercent,
      defaultOverheadPercent: settings.overheadPercent,
      minMarginPercent: settings.minMarginPercent,
    });

    if (!input.validUntil) {
      const validUntil = new Date();
      validUntil.setDate(validUntil.getDate() + settings.quoteValidityDays);
      input.validUntil = validUntil.toISOString();
    }

    const quoteNumber = await this.nextQuoteNumber(actor.organizationId);
    const payload = this.buildPersistPayload(computed, input, actor, { quoteNumber });
    const quote = await QuoteModel.create({
      ...payload,
      createdByUserId: actor.userId,
      terms: input.terms ?? settings.defaultPaymentTerms,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'quotes.create',
      resourceType: 'quote',
      resourceId: String(quote._id),
      summary: `Created quote ${quote.quoteNumber}`,
    });

    return this.getById(actor, String(quote._id));
  }

  async update(actor: TenantContext, quoteId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'quotes.update');
    const input = upsertQuoteSchema.parse(raw);
    const existing = await QuoteModel.findOne({
      _id: toObjectId(quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!existing) throw AppError.notFound('Quote not found');
    this.permissionResolver.assertResourceAccess(actor, 'quotes.update', {
      locationId: String(existing.locationId),
    });
    if (['accepted', 'declined'].includes(existing.status)) {
      throw AppError.badRequest('Accepted or declined quotes cannot be edited');
    }

    await this.assertClientAndLocation(actor, input.clientId, input.locationId, 'quotes.update');
    const settings = await this.orgSettings(actor.organizationId);
    const hydrated = await this.hydrateLinesFromServices(
      actor.organizationId,
      input.lines,
      settings.overheadPercent,
    );
    const computed = computeQuoteTotals(hydrated, {
      taxPercent: input.taxPercent ?? existing.taxPercent ?? settings.taxPercent,
      defaultOverheadPercent: settings.overheadPercent,
      minMarginPercent: settings.minMarginPercent,
    });

    const payload = this.buildPersistPayload(computed, input, actor, {
      existingStatus: existing.status,
    });
    Object.assign(existing, payload);
    await existing.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'quotes.update',
      resourceType: 'quote',
      resourceId: String(existing._id),
      summary: `Updated quote ${existing.quoteNumber}`,
    });

    return this.getById(actor, String(existing._id));
  }

  async markSent(actor: TenantContext, quoteId: string) {
    this.permissionResolver.requirePermission(actor, 'quotes.send');
    const quote = await QuoteModel.findOne({
      _id: toObjectId(quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!quote) throw AppError.notFound('Quote not found');
    this.permissionResolver.assertResourceAccess(actor, 'quotes.send', {
      locationId: String(quote.locationId),
    });
    if (quote.needsApproval && quote.status === 'pending_approval') {
      throw AppError.badRequest('Quote needs approval before sending');
    }
    quote.status = 'sent';
    quote.sentAt = new Date();
    await quote.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'quotes.send',
      resourceType: 'quote',
      resourceId: String(quote._id),
      summary: `Marked quote ${quote.quoteNumber} as sent`,
    });

    return this.getById(actor, String(quote._id));
  }

  async softDelete(actor: TenantContext, quoteId: string) {
    this.permissionResolver.requirePermission(actor, 'quotes.update');
    const quote = await QuoteModel.findOne({
      _id: toObjectId(quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!quote) throw AppError.notFound('Quote not found');
    this.permissionResolver.assertResourceAccess(actor, 'quotes.update', {
      locationId: String(quote.locationId),
    });
    quote.deletedAt = new Date();
    await quote.save();
    return { id: String(quote._id), deleted: true };
  }

  async preview(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'quotes.create');
    const input = upsertQuoteSchema.parse(raw);
    const settings = await this.orgSettings(actor.organizationId);
    const hydrated = await this.hydrateLinesFromServices(
      actor.organizationId,
      input.lines,
      settings.overheadPercent,
    );
    return computeQuoteTotals(hydrated, {
      taxPercent: input.taxPercent ?? settings.taxPercent,
      defaultOverheadPercent: settings.overheadPercent,
      minMarginPercent: settings.minMarginPercent,
    });
  }

  async getSettings(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'quotes.view');
    return this.orgSettings(actor.organizationId);
  }
}
