import { Types } from 'mongoose';
import { z } from 'zod';
import { addressInputSchema, type StoredAddress } from '../../../shared/domain/geo.js';
import { paginate, readPageQuery } from '../../../shared/http/pagination.js';
import { resolveAddress } from '../../../shared/domain/resolveAddress.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { phoneDigitPattern, storedPhone } from '../../../shared/phone.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { clientLocationIdList } from '../domain/clientLocations.js';
import {
  CLIENT_SOURCES,
  CLIENT_STATUSES,
  CLIENT_TYPES,
  ClientModel,
} from '../infrastructure/ClientModel.js';
import { parseBirthdayInput, serializeBirthday } from '../domain/birthday.js';

const addressSchema = addressInputSchema.optional();

export const createClientSchema = z.object({
  name: z.string().min(1).max(160),
  locationId: z.string().min(1).optional(),
  locationIds: z.array(z.string().min(1)).optional(),
  type: z.enum(CLIENT_TYPES).optional(),
  source: z.enum(CLIENT_SOURCES).optional(),
  status: z.enum(CLIENT_STATUSES).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(40).optional(),
  secondaryPhone: z.string().max(40).optional(),
  address: addressSchema,
  billingAddress: addressSchema,
  notes: z.string().max(4000).optional(),
  birthday: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()])
    .optional(),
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

function chosenLocationIds(input: { locationId?: string; locationIds?: string[] }) {
  const raw = input.locationIds?.length ? input.locationIds : input.locationId ? [input.locationId] : [];
  return [...new Set(raw.map((id) => id.trim()).filter(Boolean))];
}

function presentClient<
  T extends { locationId?: unknown; locationIds?: unknown[] | null; birthday?: Date | null },
>(client: T) {
  const locationIds =
    Array.isArray(client.locationIds) && client.locationIds.length
      ? client.locationIds
      : client.locationId
        ? [client.locationId]
        : [];
  return {
    ...client,
    locationId: locationIds[0] ?? client.locationId,
    locationIds,
    birthday: serializeBirthday(client.birthday ?? undefined),
  };
}

export class ClientService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  private async assertLocationsInOrg(organizationId: string, locationIds: string[]) {
    if (locationIds.length === 0) {
      throw AppError.badRequest('Choose at least one branch');
    }
    const found = await LocationModel.countDocuments({
      _id: { $in: locationIds.map((id) => toObjectId(id, 'locationId')) },
      organizationId,
      deletedAt: null,
    });
    if (found !== locationIds.length) {
      throw AppError.badRequest('Location not found in this organization');
    }
  }

  private locationClause(ids: string[]) {
    const objectIds = ids.map((id) => toObjectId(id, 'locationId'));
    return {
      $or: [{ locationIds: { $in: objectIds } }, { locationId: { $in: objectIds } }],
    };
  }

  private locationFilter(actor: TenantContext, permissionKey: string, requestedLocationId?: string) {
    const grant = actor.permissions.get(permissionKey);
    if (!grant) {
      throw AppError.forbidden(`Missing permission: ${permissionKey}`);
    }

    if (grant.scope === 'organization') {
      return requestedLocationId ? this.locationClause([requestedLocationId]) : null;
    }

    if (grant.scope === 'location') {
      if (actor.locationIds.length === 0) {
        return requestedLocationId ? this.locationClause([requestedLocationId]) : null;
      }
      if (requestedLocationId) {
        if (!actor.locationIds.includes(requestedLocationId)) {
          throw AppError.forbidden('Outside assigned locations');
        }
        return this.locationClause([requestedLocationId]);
      }
      return this.locationClause(actor.locationIds);
    }

    return requestedLocationId ? this.locationClause([requestedLocationId]) : null;
  }

  async list(actor: TenantContext, rawQuery: unknown) {
    this.permissionResolver.requirePermission(actor, 'clients.view');
    const paging = readPageQuery(rawQuery);
    const query = listClientsQuerySchema.parse(rawQuery);
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    const clauses: Record<string, unknown>[] = [];
    const locationClause = this.locationFilter(actor, 'clients.view', query.locationId);
    if (locationClause) clauses.push(locationClause);

    if (query.type) filter.type = query.type;
    if (query.status) filter.status = query.status;
    if (query.source) filter.source = query.source;
    if (query.q?.trim()) {
      const term = query.q.trim();
      const phonePattern = phoneDigitPattern(term);
      clauses.push({
        $or: [
          { name: { $regex: term, $options: 'i' } },
          { email: { $regex: term, $options: 'i' } },
          { phone: { $regex: term, $options: 'i' } },
          { secondaryPhone: { $regex: term, $options: 'i' } },
          ...(phonePattern
            ? [
                { phone: { $regex: phonePattern } },
                { secondaryPhone: { $regex: phonePattern } },
              ]
            : []),
          { 'address.city': { $regex: term, $options: 'i' } },
          { 'address.line1': { $regex: term, $options: 'i' } },
        ],
      });
    }
    if (clauses.length) filter.$and = clauses;

    const page = await paginate(
      ClientModel.find(filter)
        .populate('locationId', 'name code address')
        .populate('locationIds', 'name code address')
        .sort({ createdAt: -1, _id: -1 })
        .lean(),
      filter,
      paging,
    );
    return { ...page, items: page.items.map((item) => presentClient(item)) };
  }

  async getById(actor: TenantContext, clientId: string) {
    this.permissionResolver.requirePermission(actor, 'clients.view');
    const client = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('locationId', 'name code address')
      .populate('locationIds', 'name code address')
      .lean();

    if (!client) {
      throw AppError.notFound('Client not found');
    }

    this.permissionResolver.assertResourceAccess(actor, 'clients.view', {
      locationIds: clientLocationIdList(client),
    });

    return presentClient(client);
  }

  async create(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'clients.create');
    const input = createClientSchema.parse(raw);
    const locationIds = chosenLocationIds(input);
    await this.assertLocationsInOrg(actor.organizationId, locationIds);
    for (const locationId of locationIds) {
      this.permissionResolver.assertResourceAccess(actor, 'clients.create', { locationId });
    }

    const [address, billingAddress] = await Promise.all([
      resolveAddress(input.address),
      resolveAddress(input.billingAddress),
    ]);

    const client = await ClientModel.create({
      organizationId: actor.organizationId,
      locationId: locationIds[0],
      locationIds,
      name: input.name,
      type: input.type ?? 'residential',
      source: input.source ?? 'referral',
      status: input.status ?? 'active',
      email: input.email || undefined,
      phone: storedPhone(input.phone),
      secondaryPhone: storedPhone(input.secondaryPhone),
      address: address ?? {},
      billingAddress,
      notes: input.notes || undefined,
      birthday: input.birthday ? parseBirthdayInput(input.birthday) : undefined,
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
      locationIds: clientLocationIdList(existing),
    });

    const nextLocationIds =
      input.locationIds !== undefined || input.locationId !== undefined
        ? chosenLocationIds(input)
        : null;
    if (nextLocationIds) {
      await this.assertLocationsInOrg(actor.organizationId, nextLocationIds);
      for (const locationId of nextLocationIds) {
        this.permissionResolver.assertResourceAccess(actor, 'clients.update', { locationId });
      }
      existing.locationIds = nextLocationIds.map((id) => toObjectId(id, 'locationId'));
      existing.locationId = existing.locationIds[0]!;
    }

    if (input.name !== undefined) existing.name = input.name;
    if (input.type !== undefined) existing.type = input.type;
    if (input.source !== undefined) existing.source = input.source;
    if (input.status !== undefined) existing.status = input.status;
    if (input.email !== undefined) existing.email = input.email || undefined;
    if (input.phone !== undefined) existing.phone = storedPhone(input.phone);
    if (input.secondaryPhone !== undefined) existing.secondaryPhone = storedPhone(input.secondaryPhone);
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
    if (input.birthday !== undefined) {
      if (input.birthday) {
        existing.birthday = parseBirthdayInput(input.birthday);
      } else {
        existing.set('birthday', undefined);
      }
    }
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
      locationIds: clientLocationIdList(existing),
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
    const match: Record<string, unknown> = {
      organizationId: new Types.ObjectId(actor.organizationId),
      deletedAt: null,
    };
    const locationClause = this.locationFilter(actor, 'clients.view');
    if (locationClause) match.$and = [locationClause];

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
