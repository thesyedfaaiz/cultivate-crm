import { z } from 'zod';
import { OrganizationModel } from '../infrastructure/OrganizationModel.js';
import { LocationModel } from '../infrastructure/LocationModel.js';
import { DivisionModel } from '../infrastructure/DivisionModel.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { AppError } from '../../../shared/errors/AppError.js';

export const updateOrganizationSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  legalName: z.string().max(160).optional(),
  timezone: z.string().max(80).optional(),
  currency: z.string().length(3).optional(),
  primaryEmail: z.string().email().optional(),
  primaryPhone: z.string().max(40).optional(),
  website: z.string().url().optional().or(z.literal('')),
});

export const createLocationSchema = z.object({
  name: z.string().min(1).max(120),
  code: z.string().max(20).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
  timezone: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
  address: z
    .object({
      line1: z.string().max(160).optional(),
      line2: z.string().max(160).optional(),
      city: z.string().max(80).optional(),
      state: z.string().max(80).optional(),
      postalCode: z.string().max(30).optional(),
      country: z.string().max(80).optional(),
    })
    .optional(),
});

export const updateLocationSchema = createLocationSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export class OrganizationService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  async getOrganization(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'org.view');
    const organization = await OrganizationModel.findById(actor.organizationId).lean();
    if (!organization) {
      throw AppError.notFound('Organization not found');
    }
    return organization;
  }

  async updateOrganization(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'org.update');
    const input = updateOrganizationSchema.parse(raw);
    const organization = await OrganizationModel.findByIdAndUpdate(
      actor.organizationId,
      { $set: input },
      { new: true },
    );
    if (!organization) {
      throw AppError.notFound('Organization not found');
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'org.update',
      resourceType: 'organization',
      resourceId: actor.organizationId,
      summary: 'Updated company profile',
    });

    return organization;
  }

  async listLocations(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'locations.view');
    return LocationModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .sort({ isPrimary: -1, name: 1 })
      .lean();
  }

  async createLocation(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'locations.manage');
    const input = createLocationSchema.parse(raw);

    if (input.isPrimary) {
      await LocationModel.updateMany(
        { organizationId: actor.organizationId, deletedAt: null },
        { $set: { isPrimary: false } },
      );
    }

    const location = await LocationModel.create({
      organizationId: actor.organizationId,
      ...input,
      isPrimary: input.isPrimary ?? false,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'locations.create',
      resourceType: 'location',
      resourceId: String(location._id),
      summary: `Created location ${location.name}`,
    });

    return location;
  }

  async updateLocation(actor: TenantContext, locationId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'locations.manage');
    const input = updateLocationSchema.parse(raw);
    const location = await LocationModel.findOne({
      _id: locationId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!location) {
      throw AppError.notFound('Location not found');
    }

    if (input.isPrimary) {
      await LocationModel.updateMany(
        { organizationId: actor.organizationId, deletedAt: null, _id: { $ne: location._id } },
        { $set: { isPrimary: false } },
      );
    }

    Object.assign(location, input);
    await location.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'locations.update',
      resourceType: 'location',
      resourceId: String(location._id),
      summary: `Updated location ${location.name}`,
    });

    return location;
  }

  async listDivisions(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'org.view');
    return DivisionModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .sort({ name: 1 })
      .lean();
  }
}
