import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { countBy, paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { clientLocationIdList } from '../../clients/domain/clientLocations.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { PartnerModel } from '../../catalog/infrastructure/PartnerModel.js';
import { ServiceModel } from '../../catalog/infrastructure/ServiceModel.js';
import { VendorModel } from '../../catalog/infrastructure/VendorModel.js';
import {
  computeQuoteTotals,
  type QuoteLineInput,
} from '../domain/quoteMath.js';
import { QUOTE_STATUSES, QuoteModel } from '../infrastructure/QuoteModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { assertDesignServicePresent } from '../domain/designWork.js';
import type { NotificationPort } from '../../../infrastructure/notifications/NotificationPort.js';
import { AccessService } from '../../access/application/AccessService.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import {
  PROJECT_SUBTYPE_IDS,
  WORK_TYPE_IDS,
  lineKindError,
  quoteLinePriceError,
  quoteLineUnitError,
  servicePriceError,
  workSelectionError,
  type WorkTypeId,
} from '../../../shared/workCatalog.js';
import {
  documentBrandIdForWorkType,
  getDocumentBrand,
} from '../../../shared/documentBrand.js';

const materialSchema = z.object({
  materialId: z.string().optional(),
  materialName: z.string().min(1),
  qtyPerUnit: z.number().min(0),
  materialUnit: z.string().optional(),
  wastagePercent: z.number().min(0).max(100).optional(),
  rate: z.number().min(0),
  rateSource: z.enum(['manual', 'vendor']).optional(),
  vendorId: z.string().optional(),
  vendorName: z.string().optional(),
  rateUpdatedAt: z.string().optional(),
  added: z.boolean().optional(),
});

const extraSchema = z.object({
  label: z.string().min(1),
  amount: z.number().min(0),
  source: z.enum(['manual', 'freight']).optional(),
  vendorId: z.string().optional(),
});

const lineSchema = z.object({
  kind: z.enum(['simple', 'material', 'custom']),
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
  marginPercent: z.number().optional(),
  marginAmount: z.number().min(0).optional(),
  sellTotal: z.number().min(0).optional(),
  partnerId: z.string().optional(),
  partnerName: z.string().max(160).optional(),
  partnerRate: z.number().min(0).optional(),
  partnerUnit: z.string().max(16).optional(),
  inclusions: z.array(z.string().max(300)).max(40).optional(),
});

export const upsertQuoteSchema = z.object({
  clientId: z.string().min(1),
  locationId: z.string().min(1),
  title: z.string().min(1).max(200),
  workType: z.enum(WORK_TYPE_IDS),
  projectTypes: z.array(z.enum(PROJECT_SUBTYPE_IDS)).max(8).optional(),
  quoteDate: z.string().datetime().optional().or(z.string().optional()),
  validUntil: z.string().datetime().optional().or(z.string().optional()),
  taxPercent: z.number().min(0).max(100).optional(),
  notes: z.string().max(4000).optional(),
  terms: z.string().max(8000).optional(),
  lines: z.array(lineSchema).max(100),
  status: z.enum(['draft', 'pending_approval', 'approved', 'sent']).optional(),
  designAvailable: z.boolean().optional(),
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
  private pdfBuilder?: (actor: TenantContext, quoteId: string) => Promise<Buffer>;

  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationPort,
    private readonly accessService: AccessService,
    private readonly communicationService?: CommunicationService,
  ) {}

  attachPdf(builder: (actor: TenantContext, quoteId: string) => Promise<Buffer>) {
    this.pdfBuilder = builder;
  }

  private async notifyApprovalRequired(input: {
    organizationId: string;
    quoteNumber: string;
    title: string;
    clientId: string;
    reason: string;
    workType?: string | null;
  }) {
    if (!this.communicationService) return;
    try {
      const client = await ClientModel.findById(input.clientId).select('name').lean();
      await this.communicationService.notifyStaff('staff-approval-required', {
        organizationId: input.organizationId,
        recipientMode: 'approval',
        projectName: input.title || input.quoteNumber,
        clientId: input.clientId,
        clientName: client?.name || 'Client',
        status: input.reason,
        brandId: documentBrandIdForWorkType(input.workType),
      });
    } catch (error) {
      console.error('[messages] staff-approval-required failed', error);
    }
  }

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
      defaultWastagePercent: org.settings?.defaultWastagePercent ?? 0,
      rateStaleDays: org.settings?.rateStaleDays ?? 30,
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
    if (!clientLocationIdList(client).includes(locationId)) {
      throw AppError.badRequest('This client is not assigned to that branch');
    }
    this.permissionResolver.assertResourceAccess(actor, permissionKey, { locationId });
    return { client, location };
  }

  /** A vendor already on the quote can stay. A newly picked vendor must supply this branch. */
  private async assertVendorsForBranch(
    organizationId: string,
    locationId: string,
    lines: QuoteLineInput[],
    alreadyUsed: Set<string>,
  ) {
    const incoming = new Set<string>();
    for (const line of lines) {
      for (const material of line.materials ?? []) {
        if (material.vendorId && material.rateSource !== 'manual') incoming.add(material.vendorId);
      }
      for (const extra of line.extras ?? []) {
        if (extra.vendorId) incoming.add(extra.vendorId);
      }
    }
    const fresh = [...incoming].filter((id) => !alreadyUsed.has(id));
    if (!fresh.length) return;
    const vendors = await VendorModel.find({
      organizationId,
      deletedAt: null,
      _id: { $in: fresh.map((id) => toObjectId(id, 'vendorId')) },
    })
      .select('name locationIds')
      .lean();
    for (const id of fresh) {
      const vendor = vendors.find((item) => String(item._id) === id);
      if (!vendor) throw AppError.badRequest('One of the vendors is unknown');
      const branches = (vendor.locationIds ?? []).map((item) => String(item));
      if (!branches.includes(locationId)) {
        throw AppError.badRequest(`${vendor.name} does not supply this branch`);
      }
    }
  }

  private assertWorkLines(input: z.infer<typeof upsertQuoteSchema>) {
    const selection = workSelectionError(input.workType, input.projectTypes);
    if (selection) throw AppError.badRequest(selection);
    const workType = input.workType as WorkTypeId;
    for (const line of input.lines) {
      const kind = lineKindError(workType, line.kind);
      if (kind) throw AppError.badRequest(kind);
      const price = quoteLinePriceError(workType, line);
      if (price) throw AppError.badRequest(price);
    }
  }

  private async hydrateLinesFromServices(
    organizationId: string,
    workType: WorkTypeId,
    projectTypes: string[],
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
    const partnerIds = [
      ...new Set(lines.map((line) => line.partnerId).filter((id): id is string => Boolean(id))),
    ];
    const partners = partnerIds.length
      ? await PartnerModel.find({
          organizationId,
          deletedAt: null,
          _id: { $in: partnerIds.map((id) => toObjectId(id, 'partnerId')) },
        })
          .select('name roles isActive status')
          .lean()
      : [];
    const partnersById = new Map(partners.map((partner) => [String(partner._id), partner]));

    return lines.map((line): QuoteLineInput => {
      const service = line.serviceId ? byId.get(line.serviceId) : undefined;
      if ((line.kind === 'simple' || line.kind === 'material') && !line.serviceId) {
        throw AppError.badRequest('Choose a service.');
      }
      if (service) {
        const price = servicePriceError(service.workType, service.pricingMode, service.unit);
        if (price) throw AppError.badRequest(price);
      }
      const unit = (line.unit || service?.unit || (line.kind === 'custom' ? 'LS' : '')).trim().toUpperCase();
      const unitError = quoteLineUnitError(workType, { ...line, unit }, service?.unit);
      if (unitError) throw AppError.badRequest(unitError);

      const priced = this.withQuotePartner({ ...line, unit }, service, partnersById);

      if (line.kind === 'simple' && service) {
        return {
          ...priced,
          name: service.name,
          unit,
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
                ...(item.materialId ? { materialId: String(item.materialId) } : {}),
                materialName: item.materialName,
                qtyPerUnit: item.qtyPerUnit,
                materialUnit: item.materialUnit ?? 'EA',
                wastagePercent: item.wastagePercent ?? 0,
                rate: item.manualCost ?? 0,
                rateSource: 'manual' as const,
              }));
        return {
          ...priced,
          name: service.name,
          unit,
          description: line.description ?? service.description ?? undefined,
          overheadPercent: line.overheadPercent ?? defaultOverhead,
          labourCost: line.labourCost ?? service.costPrice ?? 0,
          unitSell: line.unitSell ?? service.sellPrice ?? undefined,
          materials,
        };
      }
      return { ...priced, unit };
    });
  }

  /**
   * The quote keeps the rate the estimator typed. It does not write that rate
   * back to the partner, and it does not replace it with the partner's saved rate.
   */
  private withQuotePartner(
    line: z.infer<typeof lineSchema>,
    service: { isDesign?: boolean | null } | undefined,
    partnersById: Map<string, { name: string; roles?: string[] | null; isActive?: boolean | null; status?: string | null }>,
  ): QuoteLineInput {
    if (!line.partnerId) {
      return {
        ...line,
        partnerId: undefined,
        partnerName: undefined,
        partnerRate: undefined,
        partnerUnit: undefined,
      };
    }
    const partner = partnersById.get(line.partnerId);
    if (!partner || partner.isActive === false || partner.status === 'inactive') {
      throw AppError.badRequest('That partner is not available on a quote.');
    }
    const needsDesigner = line.kind !== 'custom' && Boolean(service?.isDesign);
    const allowed = service || line.kind === 'custom'
      ? [needsDesigner ? 'designer' : 'subcontractor']
      : ['designer', 'subcontractor'];
    if (!(partner.roles ?? []).some((role) => allowed.includes(role))) {
      throw AppError.badRequest(
        needsDesigner ? 'Choose a designer for this service.' : 'Choose a subcontractor for this line.',
      );
    }
    return {
      ...line,
      partnerId: line.partnerId,
      partnerName: partner.name,
      partnerRate: line.partnerRate ?? 0,
      partnerUnit: line.unit,
    };
  }

  /** One flat delivery charge per vendor, once on the line, whenever a material uses that vendor. */
  private async applyVendorFreight(
    organizationId: string,
    lines: QuoteLineInput[],
  ): Promise<QuoteLineInput[]> {
    const vendorIds = [
      ...new Set(
        lines.flatMap((line) =>
          (line.materials ?? [])
            .map((item) => item.vendorId)
            .filter((id): id is string => typeof id === 'string' && Types.ObjectId.isValid(id)),
        ),
      ),
    ];
    const vendors = vendorIds.length
      ? await VendorModel.find({
          organizationId,
          _id: { $in: vendorIds.map((id) => toObjectId(id, 'vendorId')) },
          deletedAt: null,
        })
          .select('name freightAmount')
          .lean()
      : [];
    const byId = new Map(vendors.map((vendor) => [String(vendor._id), vendor]));

    return lines.map((line) => {
      if (line.partnerId) {
        return {
          ...line,
          extras: (line.extras ?? []).filter((item) => item.source !== 'freight'),
        };
      }
      if (line.kind !== 'material') return line;
      const materials = (line.materials ?? []).map((item) => {
        if (!item.vendorId || !byId.has(item.vendorId)) {
          return { ...item, rateSource: item.rateSource ?? 'manual' };
        }
        const vendor = byId.get(item.vendorId);
        return {
          ...item,
          rateSource: 'vendor' as const,
          vendorName: vendor?.name ?? item.vendorName,
        };
      });
      const extras = (line.extras ?? []).filter((item) => item.source !== 'freight');
      const seen = new Set<string>();
      for (const item of materials) {
        if (!item.vendorId || seen.has(item.vendorId)) continue;
        seen.add(item.vendorId);
        const vendor = byId.get(item.vendorId);
        const amount = vendor?.freightAmount ?? 0;
        if (!vendor || amount <= 0) continue;
        extras.push({
          label: `Delivery — ${vendor.name}`,
          amount,
          source: 'freight',
          vendorId: item.vendorId,
        });
      }
      return { ...line, materials, extras };
    });
  }

  private async withDiscountApproval(
    actor: TenantContext,
    computed: ReturnType<typeof computeQuoteTotals>,
  ) {
    let needsApproval = computed.needsApproval;
    if (computed.totalDiscount > 0) {
      const amountCents = Math.round(computed.totalDiscount * 100);
      const percent =
        computed.subtotal > 0 ? (computed.totalDiscount / computed.subtotal) * 100 : undefined;
      const evaluation = await this.accessService.evaluateLimit(
        actor,
        'quote.discount',
        amountCents,
        percent,
      );
      if (evaluation.requiresApproval) needsApproval = true;
    }
    return { ...computed, needsApproval };
  }

  private buildPersistPayload(
    computed: ReturnType<typeof computeQuoteTotals>,
    input: z.infer<typeof upsertQuoteSchema>,
    actor: TenantContext,
    extras: { quoteNumber?: string; existingStatus?: string; existingDesignAvailable?: boolean },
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
      workType: input.workType,
      projectTypes: input.projectTypes ?? [],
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
      ...(typeof input.designAvailable === 'boolean' ||
      typeof extras.existingDesignAvailable === 'boolean'
        ? {
            designAvailable:
              typeof input.designAvailable === 'boolean'
                ? input.designAvailable
                : extras.existingDesignAvailable,
          }
        : {}),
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
        marginOnSellPercent: line.marginOnSellPercent,
        ...(line.targetMarkupPercent !== undefined
          ? { targetMarkupPercent: line.targetMarkupPercent }
          : {}),
        marginMode: line.marginMode,
        ...(line.partnerId
          ? {
              partnerId: line.partnerId,
              partnerName: line.partnerName,
              partnerRate: line.partnerRate,
              partnerUnit: line.partnerUnit,
            }
          : {}),
        lowMargin: line.lowMargin,
        clientLabel: line.clientLabel,
        clientScope: line.clientScope,
        inclusions: line.inclusions,
      })),
      ...(extras.quoteNumber ? { quoteNumber: extras.quoteNumber } : {}),
    };
  }

  async list(
    actor: TenantContext,
    query: {
      clientId?: string;
      status?: string;
      q?: string;
      locationId?: string;
      unassigned?: boolean;
    } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'quotes.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...this.locationFilter(actor, 'quotes.view', query.locationId),
    };
    if (query.clientId) filter.clientId = toObjectId(query.clientId, 'clientId');
    if (query.status) filter.status = query.status;
    if (query.unassigned) {
      const used = await ProjectModel.find({
        organizationId: actor.organizationId,
        deletedAt: null,
        ...(query.clientId ? { clientId: toObjectId(query.clientId, 'clientId') } : {}),
      })
        .select('quoteId')
        .lean();
      filter._id = { $nin: used.map((project) => project.quoteId).filter(Boolean) };
    }
    if (query.q?.trim()) {
      filter.$or = [
        { title: { $regex: query.q.trim(), $options: 'i' } },
        { quoteNumber: { $regex: query.q.trim(), $options: 'i' } },
      ];
    }

    const paging = { page: query.page, pageSize: query.pageSize };
    const [page, counts] = await Promise.all([
      paginate(
        QuoteModel.find(filter)
          .populate('clientId', 'name email phone type')
          .populate('locationId', 'name code')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      countBy(QuoteModel, filter, 'status', QUOTE_STATUSES),
    ]);
    return { ...page, counts };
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
    this.assertWorkLines(input);
    const hydrated = await this.applyVendorFreight(
      actor.organizationId,
      await this.hydrateLinesFromServices(
        actor.organizationId,
        input.workType,
        input.projectTypes ?? [],
        input.lines,
        settings.overheadPercent,
      ),
    );
    await this.assertVendorsForBranch(actor.organizationId, input.locationId, hydrated, new Set());
    const taxPercent = input.taxPercent ?? settings.taxPercent;
    const computed = await this.withDiscountApproval(
      actor,
      computeQuoteTotals(hydrated, {
        taxPercent,
        defaultOverheadPercent: settings.overheadPercent,
        minMarginPercent: settings.minMarginPercent,
      }),
    );

    if (!input.validUntil) {
      const validUntil = new Date();
      validUntil.setDate(validUntil.getDate() + settings.quoteValidityDays);
      input.validUntil = validUntil.toISOString();
    }

    const quoteNumber = await this.nextQuoteNumber(actor.organizationId);
    const payload = this.buildPersistPayload(computed, input, actor, { quoteNumber });
    if (payload.designAvailable === false && payload.status !== 'draft') {
      await assertDesignServicePresent(actor.organizationId, hydrated);
    }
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

    if (quote.status === 'pending_approval') {
      await this.notifyApprovalRequired({
        organizationId: actor.organizationId,
        quoteNumber: quote.quoteNumber,
        title: quote.title,
        clientId: String(quote.clientId),
        reason: `Quote ${quote.quoteNumber} needs approval`,
        workType: quote.workType,
      });
    }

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
    this.assertWorkLines(input);
    const hydrated = await this.applyVendorFreight(
      actor.organizationId,
      await this.hydrateLinesFromServices(
        actor.organizationId,
        input.workType,
        input.projectTypes ?? [],
        input.lines,
        settings.overheadPercent,
      ),
    );
    const alreadyUsed = new Set<string>();
    for (const line of existing.lines ?? []) {
      for (const material of line.materials ?? []) {
        if (material.vendorId && material.rateSource !== 'manual') alreadyUsed.add(String(material.vendorId));
      }
      for (const extra of line.extras ?? []) {
        if (extra.vendorId) alreadyUsed.add(String(extra.vendorId));
      }
    }
    await this.assertVendorsForBranch(actor.organizationId, input.locationId, hydrated, alreadyUsed);
    const computed = await this.withDiscountApproval(
      actor,
      computeQuoteTotals(hydrated, {
        taxPercent: input.taxPercent ?? existing.taxPercent ?? settings.taxPercent,
        defaultOverheadPercent: settings.overheadPercent,
        minMarginPercent: settings.minMarginPercent,
      }),
    );

    const payload = this.buildPersistPayload(computed, input, actor, {
      existingStatus: existing.status,
      existingDesignAvailable:
        typeof existing.designAvailable === 'boolean' ? existing.designAvailable : undefined,
    });
    if (payload.designAvailable === false && payload.status !== 'draft') {
      await assertDesignServicePresent(actor.organizationId, hydrated);
    }
    const previousStatus = existing.status;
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

    if (existing.status === 'pending_approval' && previousStatus !== 'pending_approval') {
      await this.notifyApprovalRequired({
        organizationId: actor.organizationId,
        quoteNumber: existing.quoteNumber,
        title: existing.title,
        clientId: String(existing.clientId),
        reason: `Quote ${existing.quoteNumber} needs approval`,
        workType: existing.workType,
      });
    }

    return this.getById(actor, String(existing._id));
  }

  async decide(actor: TenantContext, quoteId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'approvals.decide');
    const input = z
      .object({
        decision: z.enum(['approved', 'rejected']),
        decisionNote: z.string().max(500).optional(),
      })
      .parse(raw);

    const quote = await QuoteModel.findOne({
      _id: toObjectId(quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!quote) throw AppError.notFound('Quote not found');
    this.permissionResolver.assertResourceAccess(actor, 'approvals.decide', {
      locationId: String(quote.locationId),
    });
    if (quote.status !== 'pending_approval') {
      throw AppError.conflict('Quote is not waiting for approval');
    }
    if (input.decision === 'approved' && quote.designAvailable === false) {
      await assertDesignServicePresent(actor.organizationId, quote.lines);
    }

    quote.status = input.decision === 'approved' ? 'approved' : 'draft';
    await quote.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: `quotes.${input.decision}`,
      resourceType: 'quote',
      resourceId: String(quote._id),
      summary:
        input.decision === 'approved'
          ? `Approved quote ${quote.quoteNumber}`
          : `Returned quote ${quote.quoteNumber} to draft`,
      metadata: input.decisionNote ? { decisionNote: input.decisionNote } : undefined,
    });

    const decided = await QuoteModel.findOne({
      _id: quote._id,
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name email phone type address')
      .populate('locationId', 'name code address')
      .lean();
    return decided;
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
    if (['accepted', 'declined'].includes(quote.status)) {
      throw AppError.badRequest('Accepted or declined quotes cannot be sent again.');
    }
    if (quote.needsApproval && quote.status === 'pending_approval') {
      throw AppError.badRequest('Quote needs approval before sending.');
    }
    if (quote.designAvailable === false) {
      await assertDesignServicePresent(actor.organizationId, quote.lines);
    }
    if (!this.pdfBuilder) {
      throw AppError.badRequest('Quote PDF is not available.');
    }
    const client = await ClientModel.findOne({
      _id: quote.clientId,
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .select('name email')
      .lean();
    const clientEmail = client?.email?.trim();
    if (!clientEmail) {
      throw AppError.badRequest(
        `${client?.name?.trim() || 'This client'} has no email. Add an email on the client before sending.`,
      );
    }
    const brand = getDocumentBrand(quote.workType);
    const company = brand.displayName;
    const pdf = await this.pdfBuilder(actor, String(quote._id));
    const emailDelivery = this.notifications.canDeliverEmail() ? 'smtp' : 'console';
    try {
      await this.notifications.sendEmail({
        to: clientEmail,
        subject: `Quote ${quote.quoteNumber} from ${company}`,
        heading: `Quote ${quote.quoteNumber}`,
        brandId: documentBrandIdForWorkType(quote.workType),
        text: [
          `Hello ${client?.name || 'there'},`,
          '',
          `Your quote ${quote.quoteNumber}${quote.title ? ` for ${quote.title}` : ''} is attached as a PDF.`,
          '',
          company,
        ].join('\n'),
        attachments: [
          {
            filename: `${quote.quoteNumber}.pdf`,
            content: pdf,
            contentType: 'application/pdf',
          },
        ],
      });
    } catch (error) {
      console.error('[email] quote send failed', error);
      throw AppError.badRequest(
        'The quote email could not be sent. Check outbound email settings and try again.',
      );
    }
    quote.status = 'sent';
    quote.sentAt = quote.sentAt ?? new Date();
    await quote.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'quotes.send',
      resourceType: 'quote',
      resourceId: String(quote._id),
      summary:
        emailDelivery === 'smtp'
          ? `Emailed quote ${quote.quoteNumber} to ${clientEmail}`
          : `Logged quote ${quote.quoteNumber} email to ${clientEmail}`,
    });

    return {
      quote: await this.getById(actor, String(quote._id)),
      email: { to: clientEmail, delivery: emailDelivery },
    };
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
    if (quote.status === 'accepted') {
      throw AppError.badRequest(
        'Accepted quotes cannot be removed. They are part of the sales record.',
      );
    }
    const contract = await ContractModel.findOne({
      organizationId: actor.organizationId,
      quoteId: quote._id,
      deletedAt: null,
    })
      .select('contractNumber')
      .lean();
    if (contract) {
      throw AppError.badRequest(
        `This quote has contract ${contract.contractNumber}. Handle the contract before removing the quote.`,
      );
    }
    const project = await ProjectModel.findOne({
      organizationId: actor.organizationId,
      quoteId: quote._id,
      deletedAt: null,
    })
      .select('projectNumber')
      .lean();
    if (project) {
      throw AppError.badRequest(
        `This quote is on project ${project.projectNumber} and cannot be removed.`,
      );
    }
    quote.deletedAt = new Date();
    await quote.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'quotes.delete',
      resourceType: 'quote',
      resourceId: String(quote._id),
      summary: `Removed quote ${quote.quoteNumber}`,
      metadata: { quoteNumber: quote.quoteNumber, status: quote.status },
    });
    return { id: String(quote._id), deleted: true };
  }

  async preview(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'quotes.create');
    const input = upsertQuoteSchema.parse(raw);
    const settings = await this.orgSettings(actor.organizationId);
    this.assertWorkLines(input);
    const hydrated = await this.applyVendorFreight(
      actor.organizationId,
      await this.hydrateLinesFromServices(
        actor.organizationId,
        input.workType,
        input.projectTypes ?? [],
        input.lines,
        settings.overheadPercent,
      ),
    );
    return this.withDiscountApproval(
      actor,
      computeQuoteTotals(hydrated, {
        taxPercent: input.taxPercent ?? settings.taxPercent,
        defaultOverheadPercent: settings.overheadPercent,
        minMarginPercent: settings.minMarginPercent,
      }),
    );
  }

  async getSettings(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'quotes.view');
    return this.orgSettings(actor.organizationId);
  }
}
