import { z } from 'zod';
import { OrganizationModel } from '../infrastructure/OrganizationModel.js';
import { LocationModel } from '../infrastructure/LocationModel.js';
import { DivisionModel } from '../infrastructure/DivisionModel.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { QuoteModel } from '../../quotes/infrastructure/QuoteModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { VendorModel } from '../../catalog/infrastructure/VendorModel.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { addressInputSchema, type StoredAddress } from '../../../shared/domain/geo.js';
import { resolveAddress } from '../../../shared/domain/resolveAddress.js';
import { storedPhone } from '../../../shared/phone.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { StoragePort } from '../../../infrastructure/storage/StoragePort.js';

export const updateOrganizationSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  legalName: z.string().max(160).optional(),
  timezone: z.string().max(80).optional(),
  currency: z.string().length(3).optional(),
  primaryEmail: z.string().email().optional(),
  primaryPhone: z.string().max(40).optional(),
  website: z.string().url().optional().or(z.literal('')),
  address: addressInputSchema.optional(),
  settings: z
    .object({
      rateStaleDays: z.number().int().min(1).max(3650).optional(),
      defaultWastagePercent: z.number().min(0).max(100).optional(),
      taxPercent: z.number().min(0).max(100).optional(),
      minMarginPercent: z.number().min(0).max(100).optional(),
    })
    .optional(),
});

export const createLocationSchema = z.object({
  name: z.string().min(1).max(120),
  code: z.string().trim().min(1).max(20),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
  timezone: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
  address: addressInputSchema.optional(),
});

export const updateLocationSchema = createLocationSchema.partial().extend({
  isActive: z.boolean().optional(),
});

const LOGO_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/** Rejects a file whose bytes do not match the image type it claims to be. */
function sniffedLogoType(buffer: Buffer): 'image/png' | 'image/jpeg' | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

function locationConflict(error: unknown): never {
  const duplicate = error as { code?: number; keyPattern?: Record<string, number> };
  if (duplicate.code === 11000) {
    if (duplicate.keyPattern?.code) throw AppError.conflict('A location with this code already exists');
    if (duplicate.keyPattern?.name) throw AppError.conflict('A location with this name already exists');
    throw AppError.conflict('A location with these details already exists');
  }
  throw error;
}

export class OrganizationService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly storage: StoragePort,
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
    const existing = await OrganizationModel.findById(actor.organizationId);
    if (!existing) {
      throw AppError.notFound('Organization not found');
    }
    const { settings, address, ...profile } = input;
    const $set: Record<string, unknown> = { ...profile };
    if (typeof profile.primaryPhone === 'string') {
      $set.primaryPhone = storedPhone(profile.primaryPhone) ?? '';
    }
    if (address) {
      $set.address = await resolveAddress(
        address,
        (existing.address ?? undefined) as StoredAddress | undefined,
      );
    }
    if (settings?.rateStaleDays !== undefined) $set['settings.rateStaleDays'] = settings.rateStaleDays;
    if (settings?.defaultWastagePercent !== undefined) {
      $set['settings.defaultWastagePercent'] = settings.defaultWastagePercent;
    }
    if (settings?.taxPercent !== undefined) {
      $set['settings.taxPercent'] = Math.round(settings.taxPercent * 100) / 100;
    }
    if (settings?.minMarginPercent !== undefined) {
      $set['settings.minMarginPercent'] = Math.round(settings.minMarginPercent * 100) / 100;
    }
    const organization = await OrganizationModel.findByIdAndUpdate(
      actor.organizationId,
      { $set },
      { new: true },
    );
    if (!organization) {
      throw AppError.notFound('Organization not found');
    }

    const taxOnly =
      settings?.taxPercent !== undefined &&
      Object.keys(settings).every((key) => key === 'taxPercent') &&
      Object.keys(profile).length === 0 &&
      address === undefined;

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'org.update',
      resourceType: 'organization',
      resourceId: actor.organizationId,
      summary: taxOnly
        ? `Set the default quote tax to ${$set['settings.taxPercent']}%`
        : 'Updated company profile',
    });

    return organization;
  }

  async setLogo(actor: TenantContext, declaredType: string, buffer: Buffer) {
    this.permissionResolver.requirePermission(actor, 'org.update');
    const sniffed = sniffedLogoType(buffer);
    if (!sniffed || sniffed !== declaredType) {
      throw AppError.badRequest('Upload a PNG or JPEG logo');
    }
    const existing = await OrganizationModel.findById(actor.organizationId).select('logoKey');
    if (!existing) {
      throw AppError.notFound('Organization not found');
    }
    const stored = await this.storage.put({
      organizationId: actor.organizationId,
      folder: 'brand',
      fileName: `logo.${LOGO_EXTENSION[sniffed]}`,
      contentType: sniffed,
      buffer,
    });
    const organization = await OrganizationModel.findByIdAndUpdate(
      actor.organizationId,
      { $set: { logoUrl: stored.url, logoKey: stored.key } },
      { new: true },
    );
    if (!organization) {
      throw AppError.notFound('Organization not found');
    }
    if (existing.logoKey && existing.logoKey !== stored.key) {
      await this.storage.delete(existing.logoKey);
    }
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'org.update',
      resourceType: 'organization',
      resourceId: actor.organizationId,
      summary: 'Updated company logo',
    });
    return organization;
  }

  async clearLogo(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'org.update');
    const existing = await OrganizationModel.findById(actor.organizationId).select('logoKey');
    if (!existing) {
      throw AppError.notFound('Organization not found');
    }
    const organization = await OrganizationModel.findByIdAndUpdate(
      actor.organizationId,
      { $unset: { logoUrl: 1, logoKey: 1 } },
      { new: true },
    );
    if (!organization) {
      throw AppError.notFound('Organization not found');
    }
    if (existing.logoKey) {
      await this.storage.delete(existing.logoKey);
    }
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'org.update',
      resourceType: 'organization',
      resourceId: actor.organizationId,
      summary: 'Removed company logo',
    });
    return organization;
  }

  async listLocations(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'locations.view');
    return LocationModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .sort({ createdAt: -1 })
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
      code: input.code.trim().toUpperCase(),
      address: await resolveAddress(input.address),
      isPrimary: input.isPrimary ?? false,
    }).catch(locationConflict);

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

    const { address, code, ...rest } = input;
    Object.assign(location, rest);
    if (code !== undefined) location.code = code.trim().toUpperCase();
    if (address !== undefined) {
      location.address = await resolveAddress(
        address,
        location.address as StoredAddress | undefined,
      );
    }
    await location.save().catch(locationConflict);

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

  async deleteLocation(actor: TenantContext, locationId: string) {
    this.permissionResolver.requirePermission(actor, 'locations.manage');
    const location = await LocationModel.findOne({
      _id: locationId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!location) {
      throw AppError.notFound('Location not found');
    }

    const remaining = await LocationModel.countDocuments({
      organizationId: actor.organizationId,
      deletedAt: null,
      _id: { $ne: location._id },
    });
    if (remaining === 0) {
      throw AppError.conflict('Cannot delete the only office location');
    }

    const orgFilter = { organizationId: actor.organizationId, deletedAt: null };
    const [clients, members, quotes, projects, contracts, vendors] = await Promise.all([
      ClientModel.countDocuments({
        ...orgFilter,
        $or: [{ locationId: location._id }, { locationIds: location._id }],
      }),
      MembershipModel.countDocuments({
        organizationId: actor.organizationId,
        locationIds: location._id,
        status: { $in: ['active', 'invited'] },
      }),
      QuoteModel.countDocuments({ ...orgFilter, locationId: location._id }),
      ProjectModel.countDocuments({ ...orgFilter, locationId: location._id }),
      ContractModel.countDocuments({ ...orgFilter, locationId: location._id }),
      VendorModel.countDocuments({ ...orgFilter, locationIds: location._id }),
    ]);

    if (clients > 0 || members > 0 || quotes > 0 || projects > 0 || contracts > 0 || vendors > 0) {
      const parts = [
        clients > 0 ? `${clients} client${clients === 1 ? '' : 's'}` : null,
        members > 0 ? `${members} user${members === 1 ? '' : 's'}` : null,
        quotes > 0 ? `${quotes} quote${quotes === 1 ? '' : 's'}` : null,
        projects > 0 ? `${projects} project${projects === 1 ? '' : 's'}` : null,
        contracts > 0 ? `${contracts} contract${contracts === 1 ? '' : 's'}` : null,
        vendors > 0 ? `${vendors} vendor${vendors === 1 ? '' : 's'}` : null,
      ].filter(Boolean);
      throw AppError.conflict(
        `Location is still used by ${parts.join(', ')}. Reassign those records first.`,
      );
    }

    const wasPrimary = Boolean(location.isPrimary);
    const originalName = location.name;
    // Free unique name/code indexes so the same office can be re-created later.
    await LocationModel.updateOne(
      { _id: location._id },
      {
        $set: {
          name: `${location.name} (deleted ${String(location._id).slice(-6)})`,
          isPrimary: false,
          isActive: false,
          deletedAt: new Date(),
        },
        $unset: { code: 1 },
      },
    );

    if (wasPrimary) {
      const nextPrimary = await LocationModel.findOne({
        organizationId: actor.organizationId,
        deletedAt: null,
      }).sort({ createdAt: 1 });
      if (nextPrimary) {
        nextPrimary.isPrimary = true;
        await nextPrimary.save();
      }
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'locations.delete',
      resourceType: 'location',
      resourceId: String(location._id),
      summary: `Deleted location ${originalName}`,
    });

    return { deleted: true };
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
