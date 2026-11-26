import { Types } from 'mongoose';
import { z } from 'zod';
import { addressInputSchema, type StoredAddress } from '../../../shared/domain/geo.js';
import { paginate, readPageQuery } from '../../../shared/http/pagination.js';
import { resolveAddress } from '../../../shared/domain/resolveAddress.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import {
  CLIENT_SOURCES,
  CLIENT_STATUSES,
  CLIENT_TYPES,
  ClientModel,
} from '../infrastructure/ClientModel.js';

const addressSchema = addressInputSchema.optional();

export const createClientSchema = z.object({
  name: z.string().min(1).max(160),
  locationId: z.string().min(1),
  type: z.enum(CLIENT_TYPES).optional(),
  source: z.enum(CLIENT_SOURCES).optional(),
  status: z.enum(CLIENT_STATUSES).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(40).optional(),
  secondaryPhone: z.string().max(40).optional(),
  address: addressSchema,
  billingAddress: addressSchema,
  notes: z.string().max(4000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
});

export const updateClientSchema = createClientSchema.partial();

export const listClientsQuerySchema = z.object({
  q: z.string().max(120).optional(),
  type: z.enum(CLIENT_TYPES).optional(),
  status: z.enum(CLIENT_STATUSES).optional(),
  locationId: z.string().optional(),
  source: z.enum(CLIENT_SOURCES).optional(),
});

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw AppError.badRequest(`Invalid ${label}`);
  }
  return new Types.ObjectId(id);
}

export class ClientService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  private async assertLocationInOrg(organizationId: string, locationId: string) {
    const location = await LocationModel.findOne({
      _id: toObjectId(locationId, 'locationId'),
      organizationId,
      deletedAt: null,
    }).lean();
    if (!location) {
      throw AppError.badRequest('Location not found in this organization');
    }
    return location;
  }

  private locationFilter(actor: TenantContext, permissionKey: string, requestedLocationId?: string) {
    const grant = actor.permissions.get(permissionKey);
    if (!grant) {
      throw AppError.forbidden(`Missing permission: ${permissionKey}`);
    }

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

    return requestedLocationId
      ? { locationId: toObjectId(requestedLocationId, 'locationId') }
      : {};
  }

  async list(actor: TenantContext, rawQuery: unknown) {
    this.permissionResolver.requirePermission(actor, 'clients.view');
    const paging = readPageQuery(rawQuery);
    const query = listClientsQuerySchema.parse(rawQuery);
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...this.locationFilter(actor, 'clients.view', query.locationId),
    };

    if (query.type) filter.type = query.type;
    if (query.status) filter.status = query.status;
    if (query.source) filter.source = query.source;
    if (query.q?.trim()) {
      const term = query.q.trim();
      filter.$or = [
        { name: { $regex: term, $options: 'i' } },
        { email: { $regex: term, $options: 'i' } },
        { phone: { $regex: term, $options: 'i' } },
        { 'address.city': { $regex: term, $options: 'i' } },
        { 'address.line1': { $regex: term, $options: 'i' } },
      ];
    }

    return paginate(
      ClientModel.find(filter)
        .populate('locationId', 'name code address')
        .sort({ createdAt: -1 })
        .lean(),
      filter,
      paging,
    );
  }

  async getById(actor: TenantContext, clientId: string) {
    this.permissionResolver.requirePermission(actor, 'clients.view');
    const client = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('locationId', 'name code address')
      .lean();

    if (!client) {
      throw AppError.notFound('Client not found');
    }

    this.permissionResolver.assertResourceAccess(actor, 'clients.view', {
      locationId: String(client.locationId?._id ?? client.locationId),
    });

    return client;
  }

  async create(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'clients.create');
    const input = createClientSchema.parse(raw);
    await this.assertLocationInOrg(actor.organizationId, input.locationId);
    this.permissionResolver.assertResourceAccess(actor, 'clients.create', {
      locationId: input.locationId,
    });

    const [address, billingAddress] = await Promise.all([
      resolveAddress(input.address),
      resolveAddress(input.billingAddress),
    ]);

    const client = await ClientModel.create({
      organizationId: actor.organizationId,
      locationId: input.locationId,
      name: input.name,
      type: input.type ?? 'residential',
      source: input.source ?? 'other',
      status: input.status ?? 'active',
      email: input.email || undefined,
      phone: input.phone || undefined,
      secondaryPhone: input.secondaryPhone || undefined,
      address: address ?? {},
      billingAddress,
      notes: input.notes || undefined,
      tags: input.tags ?? [],
      createdByUserId: actor.userId,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.create',
      resourceType: 'client',
      resourceId: String(client._id),
      summary: `Created client ${client.name}`,
    });

    return this.getById(actor, String(client._id));
  }

  async update(actor: TenantContext, clientId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'clients.update');
    const input = updateClientSchema.parse(raw);
    const existing = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });

    if (!existing) {
      throw AppError.notFound('Client not found');
    }

    this.permissionResolver.assertResourceAccess(actor, 'clients.update', {
      locationId: String(existing.locationId),
    });

    if (input.locationId) {
      await this.assertLocationInOrg(actor.organizationId, input.locationId);
      this.permissionResolver.assertResourceAccess(actor, 'clients.update', {
        locationId: input.locationId,
      });
      existing.locationId = toObjectId(input.locationId, 'locationId');
    }

    if (input.name !== undefined) existing.name = input.name;
    if (input.type !== undefined) existing.type = input.type;
    if (input.source !== undefined) existing.source = input.source;
    if (input.status !== undefined) existing.status = input.status;
    if (input.email !== undefined) existing.email = input.email || undefined;
    if (input.phone !== undefined) existing.phone = input.phone || undefined;
    if (input.secondaryPhone !== undefined) existing.secondaryPhone = input.secondaryPhone || undefined;
    if (input.address !== undefined) {
      existing.address = await resolveAddress(
        input.address,
        existing.address as StoredAddress | undefined,
      );
    }
    if (input.billingAddress !== undefined) {
      existing.billingAddress = await resolveAddress(
        input.billingAddress,
        existing.billingAddress as StoredAddress | undefined,
      );
    }
    if (input.notes !== undefined) existing.notes = input.notes || undefined;
    if (input.tags !== undefined) existing.tags = input.tags;

    await existing.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.update',
      resourceType: 'client',
      resourceId: String(existing._id),
      summary: `Updated client ${existing.name}`,
    });

    return this.getById(actor, String(existing._id));
  }

  async softDelete(actor: TenantContext, clientId: string) {
    this.permissionResolver.requirePermission(actor, 'clients.update');
    const existing = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });

    if (!existing) {
      throw AppError.notFound('Client not found');
    }

    this.permissionResolver.assertResourceAccess(actor, 'clients.update', {
      locationId: String(existing.locationId),
    });

    existing.deletedAt = new Date();
    existing.status = 'inactive';
    await existing.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.delete',
      resourceType: 'client',
      resourceId: String(existing._id),
      summary: `Archived client ${existing.name}`,
    });

    return { id: String(existing._id), deleted: true };
  }

  async summary(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'clients.view');
    const match = {
      organizationId: new Types.ObjectId(actor.organizationId),
      deletedAt: null,
      ...this.locationFilter(actor, 'clients.view'),
    };

    const [total, byType, byStatus] = await Promise.all([
      ClientModel.countDocuments(match),
      ClientModel.aggregate([{ $match: match }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
      ClientModel.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    return {
      total,
      byType: Object.fromEntries(byType.map((item) => [item._id, item.count])),
      byStatus: Object.fromEntries(byStatus.map((item) => [item._id, item.count])),
    };
  }
}
