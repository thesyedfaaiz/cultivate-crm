import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { storedPhone } from '../../../shared/phone.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { MaterialModel } from '../infrastructure/MaterialModel.js';
import { PartnerModel } from '../infrastructure/PartnerModel.js';
import { VendorModel } from '../infrastructure/VendorModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import {
  MATERIAL_UNITS,
  PRICING_MODES,
  SERVICE_UNITS,
  ServiceModel,
} from '../infrastructure/ServiceModel.js';
import {
  PROJECT_SUBTYPE_IDS,
  isLumpSumWork,
  servicePriceError,
  serviceWorkTypes,
  workSelectionError,
  type WorkTypeId,
} from '../../../shared/workCatalog.js';
import { stageTemplateError } from '../../projects/domain/serviceProgress.js';
import { PARTNER_TRADE_IDS } from '../domain/partnerTrades.js';

const stageTemplateSchema = z.object({
  name: z.string().min(1).max(120),
  weight: z.number().int().min(1).max(100),
  sortOrder: z.number().int().min(0).optional(),
});

const recipeItemSchema = z.object({
  materialId: z.string().optional(),
  materialName: z.string().min(1).max(120),
  qtyPerUnit: z.number().min(0),
  materialUnit: z.enum(MATERIAL_UNITS).optional(),
  wastagePercent: z.number().min(0).max(100).optional(),
  manualCost: z.number().min(0).optional(),
});

const catalogStatusSchema = z.enum(['active', 'prospect', 'inactive']);
const catalogLabelSchema = z.string().trim().min(1).max(80);

const materialSchema = z.object({
  name: z.string().min(1).max(120),
  category: catalogLabelSchema,
  defaultUnit: z.enum(MATERIAL_UNITS).optional(),
  manualCost: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

const partnerServiceSchema = z.object({
  serviceId: z.string().min(1),
  rate: z.number().min(0),
  unit: z.enum(SERVICE_UNITS).optional(),
});

const partnerSchema = z.object({
  name: z.string().min(1).max(160),
  type: z.enum(['subcontractor', 'designer', 'both']).optional(),
  roles: z.array(z.enum(['subcontractor', 'designer'])).min(1).optional(),
  trade: z.enum(PARTNER_TRADE_IDS).optional(),
  trades: z.array(z.enum(PARTNER_TRADE_IDS)).min(1).max(24).optional(),
  contactName: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  specialty: z.string().trim().min(1).max(120).optional(),
  specialties: z.array(z.string().trim().min(1).max(120)).min(1).max(24).optional(),
  locationIds: z.array(z.string().min(1)).min(1),
  status: catalogStatusSchema.optional(),
  notes: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
  services: z.array(partnerServiceSchema).optional(),
});

function partnerRoles(input: { type?: 'subcontractor' | 'designer' | 'both'; roles?: Array<'subcontractor' | 'designer'> }) {
  if (input.type === 'both') return ['subcontractor', 'designer'] as const;
  if (input.type) return [input.type] as const;
  return [...new Set(input.roles ?? [])];
}

const vendorRateSchema = z.object({
  materialId: z.string().min(1),
  locationId: z.string().min(1),
  rate: z.number().min(0),
  stock: z.number().min(0).optional(),
  unit: z.enum(MATERIAL_UNITS).optional(),
});

const vendorSchema = z.object({
  name: z.string().min(1).max(160),
  contactName: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  locationIds: z.array(z.string().min(1)).min(1),
  categories: z.array(catalogLabelSchema).min(1).max(6),
  status: catalogStatusSchema.optional(),
  freightAmount: z.number().min(0).optional(),
  notes: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
  materials: z.array(vendorRateSchema).max(2000).optional(),
});

const SERVICE_WORK_TYPES = serviceWorkTypes().map((work) => work.id) as [WorkTypeId, ...WorkTypeId[]];

export const createServiceSchema = z.object({
  name: z.string().min(1).max(160),
  category: catalogLabelSchema,
  workType: z.enum(SERVICE_WORK_TYPES),
  projectTypes: z.array(z.enum(PROJECT_SUBTYPE_IDS)).max(8).optional(),
  unit: z.enum(SERVICE_UNITS).optional(),
  pricingMode: z.enum(PRICING_MODES).optional(),
  description: z.string().max(2000).optional(),
  costPrice: z.number().min(0).optional(),
  sellPrice: z.number().min(0).optional(),
  recipe: z.array(recipeItemSchema).max(40).optional(),
  stages: z.array(stageTemplateSchema).max(30).optional(),
  isDesign: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updateServiceSchema = createServiceSchema.partial();

function recordStatus(
  status: 'active' | 'prospect' | 'inactive' | undefined,
  isActive: boolean | undefined,
) {
  const resolved = status ?? (isActive === false ? 'inactive' : 'active');
  return { status: resolved, isActive: resolved !== 'inactive' };
}

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertCatalogPrice(
  workType: string,
  pricingMode: string,
  unit: string | undefined,
  sellPrice: number,
) {
  const priceError = servicePriceError(workType, pricingMode, unit);
  if (priceError) throw AppError.badRequest(priceError);
  if (pricingMode === 'simple' && sellPrice <= 0) {
    throw AppError.badRequest(
      isLumpSumWork(workType)
        ? 'Lump-sum services need a sell price'
        : 'Simple-rate services need a sell price',
    );
  }
}

export class CatalogService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  async listServices(
    actor: TenantContext,
    query: { q?: string; workType?: string; category?: string; activeOnly?: boolean } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'catalog.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.activeOnly !== false) filter.isActive = true;
    if (query.workType) filter.workType = query.workType;
    if (query.category) filter.category = query.category;
    if (query.q?.trim()) {
      filter.name = { $regex: query.q.trim(), $options: 'i' };
    }

    const lumpTypes = serviceWorkTypes()
      .filter((item) => item.price === 'lump')
      .map((item) => item.id);
    const rateTypes = serviceWorkTypes()
      .filter((item) => item.price === 'rate')
      .map((item) => item.id);
    const [page, active, simple, lump, recipe] = await Promise.all([
      paginate(ServiceModel.find(filter).sort({ createdAt: -1, _id: -1 }).lean(), filter, query),
      ServiceModel.countDocuments({ ...filter, isActive: { $ne: false } }),
      ServiceModel.countDocuments({ ...filter, pricingMode: 'simple', workType: { $in: rateTypes } }),
      ServiceModel.countDocuments({ ...filter, workType: { $in: lumpTypes } }),
      ServiceModel.countDocuments({
        ...filter,
        pricingMode: { $ne: 'simple' },
        workType: { $in: rateTypes },
      }),
    ]);
    return { ...page, counts: { active, simple, lump, recipe } };
  }

  async getService(actor: TenantContext, serviceId: string) {
    this.permissionResolver.requirePermission(actor, 'catalog.view');
    const service = await ServiceModel.findOne({
      _id: toObjectId(serviceId, 'serviceId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    }).lean();
    if (!service) throw AppError.notFound('Service not found');
    return service;
  }

  async createService(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const input = createServiceSchema.parse(raw);
    const lump = isLumpSumWork(input.workType);
    const pricingMode = input.pricingMode ?? 'simple';
    const unit = input.unit ?? (lump ? 'LS' : 'SF');
    const selection = workSelectionError(input.workType, input.projectTypes);
    if (selection) throw AppError.badRequest(selection);
    assertCatalogPrice(input.workType, pricingMode, unit, input.sellPrice ?? 0);
    const stagesError = stageTemplateError(input.stages);
    if (stagesError) throw AppError.badRequest(stagesError);

    const service = await ServiceModel.create({
      organizationId: actor.organizationId,
      name: input.name,
      category: input.category,
      workType: input.workType,
      projectTypes: lump ? [] : (input.projectTypes ?? []),
      unit,
      pricingMode,
      description: input.description,
      costPrice: input.costPrice ?? 0,
      sellPrice: input.sellPrice ?? 0,
      recipe:
        !lump && pricingMode === 'material'
          ? await this.resolveRecipe(actor.organizationId, input.recipe ?? [])
          : [],
      stages: (input.stages ?? []).map((stage, index) => ({
        name: stage.name.trim(),
        weight: stage.weight,
        sortOrder: stage.sortOrder ?? index,
      })),
      isDesign: input.isDesign ?? false,
      isActive: input.isActive ?? true,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'catalog.service.create',
      resourceType: 'service',
      resourceId: String(service._id),
      summary: `Created service ${service.name}`,
    });

    return service.toObject();
  }

  async updateService(actor: TenantContext, serviceId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const input = updateServiceSchema.parse(raw);
    const service = await ServiceModel.findOne({
      _id: toObjectId(serviceId, 'serviceId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!service) throw AppError.notFound('Service not found');

    if (input.name !== undefined) service.name = input.name;
    if (input.category !== undefined) service.category = input.category;
    if (input.workType !== undefined) service.workType = input.workType;
    if (input.projectTypes !== undefined) service.projectTypes = input.projectTypes;
    if (input.unit !== undefined) service.unit = input.unit;
    if (input.pricingMode !== undefined) service.pricingMode = input.pricingMode;
    if (input.description !== undefined) service.description = input.description;
    if (input.costPrice !== undefined) service.costPrice = input.costPrice;
    if (input.sellPrice !== undefined) service.sellPrice = input.sellPrice;
    if (input.recipe !== undefined) {
      const mode = input.pricingMode ?? service.pricingMode;
      service.recipe = (
        mode === 'material' ? await this.resolveRecipe(actor.organizationId, input.recipe) : []
      ) as typeof service.recipe;
    }
    if (input.stages !== undefined) {
      const stagesError = stageTemplateError(input.stages);
      if (stagesError) throw AppError.badRequest(stagesError);
      service.stages = input.stages.map((stage, index) => ({
        name: stage.name.trim(),
        weight: stage.weight,
        sortOrder: stage.sortOrder ?? index,
      })) as typeof service.stages;
    }
    if (input.isDesign !== undefined) service.isDesign = input.isDesign;
    if (input.isActive !== undefined) service.isActive = input.isActive;

    const lump = isLumpSumWork(service.workType);
    if (lump && !service.unit) service.unit = 'LS';
    const selection = workSelectionError(service.workType, service.projectTypes ?? []);
    if (selection) throw AppError.badRequest(selection);
    assertCatalogPrice(service.workType, service.pricingMode, service.unit, service.sellPrice ?? 0);
    if (lump) service.recipe.splice(0, service.recipe.length);

    await service.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'catalog.service.update',
      resourceType: 'service',
      resourceId: String(service._id),
      summary: `Updated service ${service.name}`,
    });

    return service.toObject();
  }

  async archiveService(actor: TenantContext, serviceId: string) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const service = await ServiceModel.findOne({
      _id: toObjectId(serviceId, 'serviceId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!service) throw AppError.notFound('Service not found');
    service.deletedAt = new Date();
    service.isActive = false;
    await service.save();
    return { id: String(service._id), deleted: true };
  }

  private async resolveRecipe(
    organizationId: string,
    recipe: z.infer<typeof recipeItemSchema>[],
  ) {
    const ids = recipe
      .map((item) => item.materialId)
      .filter((id): id is string => Boolean(id));
    const materials = ids.length
      ? await MaterialModel.find({
          organizationId,
          _id: { $in: ids.map((id) => toObjectId(id, 'materialId')) },
          deletedAt: null,
        }).lean()
      : [];
    const byId = new Map(materials.map((item) => [String(item._id), item]));

    return recipe.map((item) => {
      if (!item.materialId) {
        return {
          materialName: item.materialName,
          qtyPerUnit: item.qtyPerUnit,
          materialUnit: item.materialUnit || 'EA',
          wastagePercent: item.wastagePercent ?? 0,
          manualCost: item.manualCost ?? 0,
        };
      }
      const material = byId.get(item.materialId);
      if (!material) throw AppError.badRequest(`Unknown material: ${item.materialName}`);
      return {
        materialId: material._id,
        materialName: material.name,
        qtyPerUnit: item.qtyPerUnit,
        materialUnit: item.materialUnit || material.defaultUnit,
        wastagePercent: item.wastagePercent ?? 0,
        manualCost: item.manualCost ?? material.manualCost ?? 0,
      };
    });
  }

  private async assertUniqueName(
    collection: 'material' | 'vendor' | 'partner',
    organizationId: string,
    name: string,
    ignoreId?: string,
  ) {
    const filter = {
      organizationId,
      deletedAt: null,
      name: { $regex: `^${escapeRegex(name.trim())}$`, $options: 'i' },
      ...(ignoreId ? { _id: { $ne: toObjectId(ignoreId, 'id') } } : {}),
    };
    const existing =
      collection === 'material'
        ? await MaterialModel.findOne(filter).lean()
        : collection === 'vendor'
          ? await VendorModel.findOne(filter).lean()
          : await PartnerModel.findOne(filter).lean();
    if (existing) throw AppError.conflict(`“${name.trim()}” is already in the catalog`);
  }

  private async resolvePartnerServices(
    organizationId: string,
    incoming: Array<{ serviceId: string; rate: number; unit?: string }>,
  ) {
    const ids = [...new Set(incoming.map((item) => item.serviceId))];
    const services = ids.length
      ? await ServiceModel.find({
          organizationId,
          _id: { $in: ids.map((id) => toObjectId(id, 'serviceId')) },
          deletedAt: null,
        }).lean()
      : [];
    const byId = new Map(services.map((item) => [String(item._id), item]));
    return ids.map((id) => {
      const service = byId.get(id);
      if (!service) throw AppError.badRequest('One of the partner services is unknown');
      const source = incoming.find((item) => item.serviceId === id);
      return {
        serviceId: service._id,
        serviceName: service.name,
        rate: source?.rate ?? 0,
        unit: service.unit,
      };
    });
  }

  private partnerTaxonomy(input: z.infer<typeof partnerSchema>) {
    const trades = [
      ...new Set(
        (input.trades?.length ? input.trades : input.trade ? [input.trade] : []).filter(Boolean),
      ),
    ];
    const specialties = [
      ...new Set(
        (input.specialties?.length
          ? input.specialties.map((row) => row.trim()).filter(Boolean)
          : input.specialty?.trim()
            ? [input.specialty.trim()]
            : []
        ).filter(Boolean),
      ),
    ];
    return { trades, specialties };
  }

  private partnerIdentity(input: z.infer<typeof partnerSchema>) {
    const roles = partnerRoles(input);
    if (!roles.length) throw AppError.badRequest('Choose a partner type');
    const isSubcontractor = roles.includes('subcontractor');
    const { trades, specialties } = this.partnerTaxonomy(input);
    if (isSubcontractor && trades.length === 0) {
      throw AppError.badRequest('Choose at least one trade for this subcontractor');
    }
    if (specialties.length === 0) {
      throw AppError.badRequest('Choose at least one specialty');
    }
    return {
      roles: [...roles],
      trades: isSubcontractor ? trades : [],
      specialties,
      trade: isSubcontractor ? trades[0] : undefined,
      specialty: specialties.join(' · '),
    };
  }

  private presentPartner(partner: {
    _id: Types.ObjectId;
    name: string;
    roles?: string[] | null;
    trade?: string | null;
    trades?: string[] | null;
    contactName?: string | null;
    phone?: string | null;
    email?: string | null;
    specialty?: string | null;
    specialties?: string[] | null;
    locationIds?: Array<Types.ObjectId | { _id?: Types.ObjectId; name?: string } | null> | null;
    status?: 'active' | 'prospect' | 'inactive' | null;
    notes?: string | null;
    isActive?: boolean | null;
    services?: Array<{
      serviceId: Types.ObjectId;
      serviceName: string;
      rate: number;
      unit?: string | null;
    }> | null;
    createdAt?: Date | null;
  }) {
    const flags = recordStatus(partner.status ?? undefined, partner.isActive !== false);
    const locations = (partner.locationIds ?? []).flatMap((item) => {
      if (!item) return [];
      if (item instanceof Types.ObjectId) return [{ _id: String(item), name: '' }];
      const id = item._id ? String(item._id) : '';
      if (!id) return [];
      return [{ _id: id, name: item.name ?? '' }];
    });
    const isSubcontractor = (partner.roles ?? []).includes('subcontractor');
    const trades =
      (partner.trades?.length ? partner.trades : partner.trade ? [partner.trade] : []).filter(
        Boolean,
      ) as string[];
    const specialties = (
      partner.specialties?.length
        ? partner.specialties
        : partner.specialty
          ? [partner.specialty]
          : []
    ).filter(Boolean) as string[];
    return {
      _id: String(partner._id),
      name: partner.name,
      roles: partner.roles ?? [],
      trades: isSubcontractor ? trades : [],
      trade: isSubcontractor ? trades[0] ?? partner.trade ?? undefined : undefined,
      specialties,
      specialty: specialties.length ? specialties.join(' · ') : partner.specialty || undefined,
      contactName: partner.contactName,
      phone: partner.phone,
      email: partner.email,
      locationIds: locations.map((item) => item._id),
      locations,
      status: flags.status,
      notes: partner.notes,
      isActive: flags.isActive,
      services: (partner.services ?? []).map((item) => ({
        serviceId: String(item.serviceId),
        serviceName: item.serviceName,
        rate: item.rate,
        unit: item.unit || undefined,
      })),
      createdAt: partner.createdAt,
    };
  }

  async listMaterials(
    actor: TenantContext,
    query: { q?: string; category?: string; activeOnly?: boolean } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'catalog.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.activeOnly !== false) filter.isActive = true;
    if (query.category) filter.category = query.category;
    if (query.q?.trim()) filter.name = { $regex: query.q.trim(), $options: 'i' };
    const [page, active] = await Promise.all([
      paginate(MaterialModel.find(filter).sort({ createdAt: -1, _id: -1 }).lean(), filter, query),
      MaterialModel.countDocuments({ ...filter, isActive: { $ne: false } }),
    ]);
    return { ...page, counts: { active } };
  }

  async createMaterial(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const input = materialSchema.parse(raw);
    await this.assertUniqueName('material', actor.organizationId, input.name);
    const material = await MaterialModel.create({
      organizationId: actor.organizationId,
      name: input.name.trim(),
      category: input.category,
      defaultUnit: input.defaultUnit ?? 'EA',
      manualCost: input.manualCost ?? 0,
      isActive: input.isActive ?? true,
    });
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'catalog.material.create',
      resourceType: 'material',
      resourceId: String(material._id),
      summary: `Created material ${material.name}`,
    });
    return material.toObject();
  }

  async updateMaterial(actor: TenantContext, materialId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const input = materialSchema.partial().parse(raw);
    const material = await MaterialModel.findOne({
      _id: toObjectId(materialId, 'materialId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!material) throw AppError.notFound('Material not found');
    if (input.name !== undefined) {
      await this.assertUniqueName('material', actor.organizationId, input.name, materialId);
      material.name = input.name.trim();
    }
    if (input.category !== undefined) material.category = input.category;
    if (input.defaultUnit !== undefined) material.defaultUnit = input.defaultUnit;
    if (input.manualCost !== undefined) material.manualCost = input.manualCost;
    if (input.isActive !== undefined) material.isActive = input.isActive;
    await material.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'catalog.material.update',
      resourceType: 'material',
      resourceId: String(material._id),
      summary: `Updated material ${material.name}`,
    });
    return material.toObject();
  }

  async archiveMaterial(actor: TenantContext, materialId: string) {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    const material = await MaterialModel.findOne({
      _id: toObjectId(materialId, 'materialId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!material) throw AppError.notFound('Material not found');
    material.deletedAt = new Date();
    material.isActive = false;
    await material.save();
    return { id: String(material._id), deleted: true };
  }

  private async assertVendorLocations(organizationId: string, locationIds: string[]) {
    const unique = [...new Set(locationIds)];
    if (unique.length === 0) throw AppError.badRequest('Choose at least one branch');
    const found = await LocationModel.countDocuments({
      organizationId,
      deletedAt: null,
      _id: { $in: unique.map((id) => toObjectId(id, 'locationId')) },
    });
    if (found !== unique.length) throw AppError.badRequest('One of the branches is unknown');
    return unique.map((id) => toObjectId(id, 'locationId'));
  }

  private async presentVendor(vendor: {
    _id: Types.ObjectId;
    name: string;
    contactName?: string | null;
    phone?: string | null;
    email?: string | null;
    locationIds?: Array<Types.ObjectId | { _id?: Types.ObjectId; name?: string } | null> | null;
    categories?: string[] | null;
    status?: 'active' | 'prospect' | 'inactive' | null;
    freightAmount?: number | null;
    notes?: string | null;
    isActive?: boolean | null;
    materials?: Array<{
      _id?: Types.ObjectId;
      materialId: Types.ObjectId;
      locationId?: Types.ObjectId | null;
      rate: number;
      stock?: number | null;
      unit?: string | null;
      rateUpdatedAt: Date;
    }>;
  }) {
    const ids = (vendor.materials ?? []).map((item) => item.materialId);
    const materials = ids.length
      ? await MaterialModel.find({ _id: { $in: ids } }).select('name').lean()
      : [];
    const names = new Map(materials.map((item) => [String(item._id), item.name]));
    const locations = (vendor.locationIds ?? []).flatMap((item) => {
      if (!item) return [];
      if (item instanceof Types.ObjectId) return [{ _id: String(item), name: '' }];
      const id = item._id ? String(item._id) : '';
      if (!id) return [];
      return [{ _id: id, name: item.name ?? '' }];
    });
    const flags = recordStatus(vendor.status ?? undefined, vendor.isActive !== false);
    return {
      _id: vendor._id,
      name: vendor.name,
      contactName: vendor.contactName,
      phone: vendor.phone,
      email: vendor.email,
      locationIds: locations.map((item) => item._id),
      locations,
      categories: vendor.categories ?? [],
      status: flags.status,
      freightAmount: vendor.freightAmount ?? 0,
      notes: vendor.notes,
      isActive: flags.isActive,
      materials: (vendor.materials ?? []).map((item) => ({
        _id: item._id,
        materialId: String(item.materialId),
        materialName: names.get(String(item.materialId)) ?? 'Material',
        ...(item.locationId ? { locationId: String(item.locationId) } : {}),
        rate: item.rate,
        stock: item.stock ?? 0,
        unit: item.unit || 'EA',
        rateUpdatedAt: item.rateUpdatedAt,
      })),
    };
  }

  private async resolveVendorRates(
    organizationId: string,
    incoming: z.infer<typeof vendorRateSchema>[],
    existing: Array<{
      materialId: Types.ObjectId;
      locationId?: Types.ObjectId | null;
      rate: number;
      rateUpdatedAt: Date;
    }>,
    locationIds: Types.ObjectId[],
  ) {
    const allowed = new Set(locationIds.map((id) => String(id)));
    const seen = new Set<string>();
    for (const item of incoming) {
      if (!allowed.has(item.locationId)) {
        throw AppError.badRequest('A rate must use one of this vendor\'s branches');
      }
      const key = `${item.materialId}:${item.locationId}`;
      if (seen.has(key)) throw AppError.badRequest('This branch already has a rate for that material');
      seen.add(key);
    }
    const materials = incoming.length
      ? await MaterialModel.find({
          organizationId,
          _id: { $in: incoming.map((item) => toObjectId(item.materialId, 'materialId')) },
          deletedAt: null,
        }).lean()
      : [];
    const byId = new Map(materials.map((item) => [String(item._id), item]));
    return incoming.map((item) => {
      const material = byId.get(item.materialId);
      if (!material) throw AppError.badRequest('One of the vendor rates uses an unknown material');
      const previous = existing.find(
        (rate) =>
          String(rate.materialId) === item.materialId && String(rate.locationId ?? '') === item.locationId,
      );
      const rateChanged = !previous || previous.rate !== item.rate;
      return {
        materialId: material._id,
        locationId: toObjectId(item.locationId, 'locationId'),
        rate: item.rate,
        stock: item.stock ?? 0,
        unit: material.defaultUnit,
        rateUpdatedAt: rateChanged || !previous ? new Date() : previous.rateUpdatedAt,
      };
    });
  }

  async listVendors(
    actor: TenantContext,
    query: { q?: string; activeOnly?: boolean; locationId?: string } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'vendors.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.activeOnly !== false) filter.isActive = true;
    if (query.q?.trim()) filter.name = { $regex: query.q.trim(), $options: 'i' };
    if (query.locationId) filter.locationIds = toObjectId(query.locationId, 'locationId');
    const [page, active, withRates] = await Promise.all([
      paginate(
        VendorModel.find(filter).populate('locationIds', 'name').sort({ createdAt: -1, _id: -1 }).lean(),
        filter,
        query,
      ),
      VendorModel.countDocuments({ ...filter, status: 'active' }),
      VendorModel.countDocuments({ ...filter, 'materials.0': { $exists: true } }),
    ]);
    const items = await Promise.all(page.items.map((vendor) => this.presentVendor(vendor)));
    return { ...page, items, counts: { active, withRates } };
  }

  async getVendor(actor: TenantContext, vendorId: string) {
    this.permissionResolver.requirePermission(actor, 'vendors.view');
    const vendor = await VendorModel.findOne({
      _id: toObjectId(vendorId, 'vendorId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('locationIds', 'name')
      .lean();
    if (!vendor) throw AppError.notFound('Vendor not found');
    return this.presentVendor(vendor);
  }

  async createVendor(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'vendors.manage');
    const input = vendorSchema.parse(raw);
    await this.assertUniqueName('vendor', actor.organizationId, input.name);
    const locationIds = await this.assertVendorLocations(actor.organizationId, input.locationIds);
    const materials = await this.resolveVendorRates(
      actor.organizationId,
      input.materials ?? [],
      [],
      locationIds,
    );
    const flags = recordStatus(input.status, input.isActive);
    const vendor = await VendorModel.create({
      organizationId: actor.organizationId,
      name: input.name.trim(),
      contactName: input.contactName,
      phone: storedPhone(input.phone),
      email: input.email || undefined,
      locationIds,
      categories: input.categories,
      status: flags.status,
      freightAmount: input.freightAmount ?? 0,
      notes: input.notes,
      materials,
      isActive: flags.isActive,
    });
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'vendors.create',
      resourceType: 'vendor',
      resourceId: String(vendor._id),
      summary: `Created vendor ${vendor.name}`,
    });
    return this.presentVendor(vendor.toObject());
  }

  async updateVendor(actor: TenantContext, vendorId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'vendors.manage');
    const input = vendorSchema.partial().parse(raw);
    const vendor = await VendorModel.findOne({
      _id: toObjectId(vendorId, 'vendorId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!vendor) throw AppError.notFound('Vendor not found');
    if (input.name !== undefined) {
      await this.assertUniqueName('vendor', actor.organizationId, input.name, vendorId);
      vendor.name = input.name.trim();
    }
    if (input.contactName !== undefined) vendor.contactName = input.contactName;
    if (input.phone !== undefined) vendor.phone = storedPhone(input.phone);
    if (input.email !== undefined) vendor.email = input.email || undefined;
    if (input.locationIds !== undefined) {
      vendor.locationIds = await this.assertVendorLocations(actor.organizationId, input.locationIds);
    }
    if (input.categories !== undefined) vendor.categories = input.categories;
    if (input.status !== undefined) {
      const flags = recordStatus(input.status, undefined);
      vendor.status = flags.status;
      vendor.isActive = flags.isActive;
    } else if (input.isActive !== undefined) {
      const flags = recordStatus(undefined, input.isActive);
      vendor.status = flags.status;
      vendor.isActive = flags.isActive;
    }
    if (input.freightAmount !== undefined) vendor.freightAmount = input.freightAmount;
    if (input.notes !== undefined) vendor.notes = input.notes;
    if (input.materials !== undefined) {
      vendor.materials = (await this.resolveVendorRates(
        actor.organizationId,
        input.materials,
        vendor.materials ?? [],
        vendor.locationIds ?? [],
      )) as typeof vendor.materials;
    } else if (input.locationIds !== undefined) {
      const allowed = new Set((vendor.locationIds ?? []).map((id) => String(id)));
      vendor.materials = (vendor.materials ?? []).filter(
        (item) => !item.locationId || allowed.has(String(item.locationId)),
      ) as typeof vendor.materials;
    }
    await vendor.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'vendors.update',
      resourceType: 'vendor',
      resourceId: String(vendor._id),
      summary: `Updated vendor ${vendor.name}`,
    });
    return this.presentVendor(vendor.toObject());
  }

  async archiveVendor(actor: TenantContext, vendorId: string) {
    this.permissionResolver.requirePermission(actor, 'vendors.manage');
    const vendor = await VendorModel.findOne({
      _id: toObjectId(vendorId, 'vendorId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!vendor) throw AppError.notFound('Vendor not found');
    vendor.deletedAt = new Date();
    vendor.status = 'inactive';
    vendor.isActive = false;
    await vendor.save();
    return { id: String(vendor._id), deleted: true };
  }

  async listPartners(
    actor: TenantContext,
    query: {
      q?: string;
      activeOnly?: boolean;
      serviceId?: string;
      role?: string;
      type?: string;
      specialty?: string;
      status?: string;
      locationId?: string;
    } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'partners.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.activeOnly !== false) filter.isActive = true;
    if (query.q?.trim()) filter.name = { $regex: query.q.trim(), $options: 'i' };
    if (query.serviceId) filter['services.serviceId'] = toObjectId(query.serviceId, 'serviceId');
    if (query.locationId) filter.locationIds = toObjectId(query.locationId, 'locationId');
    const specialty = query.specialty?.trim();
    if (specialty) {
      filter.$or = [{ specialty }, { specialties: specialty }];
    }
    if (query.status === 'active' || query.status === 'prospect' || query.status === 'inactive') {
      filter.status = query.status;
    }
    // Type matches the badge on the list. `role` still means "has this role",
    // so a partner who is both still appears when a quote asks for a designer.
    if (query.type === 'subcontractor') {
      filter.roles = { $all: ['subcontractor'], $nin: ['designer'] };
    } else if (query.type === 'designer') {
      filter.roles = { $all: ['designer'], $nin: ['subcontractor'] };
    } else if (query.type === 'both') {
      filter.roles = { $all: ['subcontractor', 'designer'] };
    } else if (query.role === 'subcontractor' || query.role === 'designer') {
      filter.roles = query.role;
    }
    const [page, active, withServices] = await Promise.all([
      paginate(
        PartnerModel.find(filter).populate('locationIds', 'name').sort({ createdAt: -1, _id: -1 }).lean(),
        filter,
        query,
      ),
      PartnerModel.countDocuments({ ...filter, status: 'active' }),
      PartnerModel.countDocuments({ ...filter, 'services.0': { $exists: true } }),
    ]);
    return {
      ...page,
      items: page.items.map((partner) => this.presentPartner(partner)),
      counts: { active, withServices },
    };
  }

  async getPartner(actor: TenantContext, partnerId: string) {
    this.permissionResolver.requirePermission(actor, 'partners.view');
    const partner = await PartnerModel.findOne({
      _id: toObjectId(partnerId, 'partnerId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('locationIds', 'name')
      .lean();
    if (!partner) throw AppError.notFound('Partner not found');
    return this.presentPartner(partner);
  }

  async createPartner(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'partners.manage');
    const input = partnerSchema.parse(raw);
    const identity = this.partnerIdentity(input);
    await this.assertUniqueName('partner', actor.organizationId, input.name);
    const services = await this.resolvePartnerServices(actor.organizationId, input.services ?? []);
    const locationIds = await this.assertVendorLocations(actor.organizationId, input.locationIds);
    const flags = recordStatus(input.status, input.isActive);
    const partner = await PartnerModel.create({
      organizationId: actor.organizationId,
      name: input.name.trim(),
      roles: identity.roles,
      trade: identity.trade,
      trades: identity.trades,
      specialty: identity.specialty,
      specialties: identity.specialties,
      contactName: input.contactName,
      phone: storedPhone(input.phone),
      email: input.email || undefined,
      locationIds,
      status: flags.status,
      notes: input.notes,
      services,
      isActive: flags.isActive,
    });
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'partners.create',
      resourceType: 'partner',
      resourceId: String(partner._id),
      summary: `Created partner ${partner.name}`,
    });
    return this.presentPartner(partner.toObject());
  }

  async updatePartner(actor: TenantContext, partnerId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'partners.manage');
    const input = partnerSchema.parse(raw);
    const identity = this.partnerIdentity(input);
    const partner = await PartnerModel.findOne({
      _id: toObjectId(partnerId, 'partnerId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!partner) throw AppError.notFound('Partner not found');
    await this.assertUniqueName('partner', actor.organizationId, input.name, partnerId);
    partner.name = input.name.trim();
    partner.roles = identity.roles;
    partner.set('trade', identity.trade);
    partner.trades = identity.trades;
    partner.contactName = input.contactName;
    partner.phone = storedPhone(input.phone);
    partner.email = input.email || undefined;
    partner.specialty = identity.specialty;
    partner.specialties = identity.specialties;
    partner.locationIds = await this.assertVendorLocations(actor.organizationId, input.locationIds);
    const flags = recordStatus(input.status, input.isActive);
    partner.status = flags.status;
    partner.isActive = flags.isActive;
    partner.notes = input.notes;
    if (input.services !== undefined) {
      partner.services = (await this.resolvePartnerServices(
        actor.organizationId,
        input.services,
      )) as typeof partner.services;
    }
    await partner.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'partners.update',
      resourceType: 'partner',
      resourceId: String(partner._id),
      summary: `Updated partner ${partner.name}`,
    });
    return this.presentPartner(partner.toObject());
  }

  async archivePartner(actor: TenantContext, partnerId: string) {
    this.permissionResolver.requirePermission(actor, 'partners.manage');
    const partner = await PartnerModel.findOne({
      _id: toObjectId(partnerId, 'partnerId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!partner) throw AppError.notFound('Partner not found');
    partner.deletedAt = new Date();
    partner.status = 'inactive';
    partner.isActive = false;
    await partner.save();
    return { id: String(partner._id), deleted: true };
  }
}
