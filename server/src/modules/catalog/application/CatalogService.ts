import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import {
  PRICING_MODES,
  SERVICE_CATEGORIES,
  SERVICE_UNITS,
  ServiceModel,
} from '../infrastructure/ServiceModel.js';

const recipeItemSchema = z.object({
  materialName: z.string().min(1).max(120),
  qtyPerUnit: z.number().min(0),
  materialUnit: z.string().max(20).optional(),
  wastagePercent: z.number().min(0).max(100).optional(),
  manualCost: z.number().min(0).optional(),
});

export const createServiceSchema = z.object({
  name: z.string().min(1).max(160),
  category: z.enum(SERVICE_CATEGORIES).optional(),
  unit: z.enum(SERVICE_UNITS).optional(),
  pricingMode: z.enum(PRICING_MODES).optional(),
  description: z.string().max(2000).optional(),
  costPrice: z.number().min(0).optional(),
  sellPrice: z.number().min(0).optional(),
  recipe: z.array(recipeItemSchema).max(40).optional(),
  isActive: z.boolean().optional(),
});

export const updateServiceSchema = createServiceSchema.partial();

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

export class CatalogService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  async listServices(actor: TenantContext, query: { q?: string; category?: string; activeOnly?: boolean }) {
    this.permissionResolver.requirePermission(actor, 'catalog.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.activeOnly !== false) filter.isActive = true;
    if (query.category) filter.category = query.category;
    if (query.q?.trim()) {
      filter.name = { $regex: query.q.trim(), $options: 'i' };
    }
    return ServiceModel.find(filter).sort({ name: 1 }).lean();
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
    const pricingMode = input.pricingMode ?? 'simple';

    if (pricingMode === 'simple' && (input.sellPrice ?? 0) <= 0) {
      throw AppError.badRequest('Simple-rate services need a sell price');
    }

    const service = await ServiceModel.create({
      organizationId: actor.organizationId,
      name: input.name,
      category: input.category ?? 'landscape',
      unit: input.unit ?? 'SF',
      pricingMode,
      description: input.description,
      costPrice: input.costPrice ?? 0,
      sellPrice: input.sellPrice ?? 0,
      recipe: pricingMode === 'material' ? input.recipe ?? [] : [],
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
    if (input.unit !== undefined) service.unit = input.unit;
    if (input.pricingMode !== undefined) service.pricingMode = input.pricingMode;
    if (input.description !== undefined) service.description = input.description;
    if (input.costPrice !== undefined) service.costPrice = input.costPrice;
    if (input.sellPrice !== undefined) service.sellPrice = input.sellPrice;
    if (input.recipe !== undefined) service.recipe = input.recipe as typeof service.recipe;
    if (input.isActive !== undefined) service.isActive = input.isActive;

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
}
