import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { VendorModel } from '../../catalog/infrastructure/VendorModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { PAYMENT_METHOD_IDS } from '../domain/paymentMethods.js';
import { VendorPaymentModel } from '../infrastructure/VendorPaymentModel.js';

const recordSchema = z.object({
  locationId: z.string().min(1),
  amount: z.number().positive().max(100_000_000),
  paidAt: z.string().min(8),
  method: z.enum(PAYMENT_METHOD_IDS),
  description: z.string().trim().min(1, 'Say what this payment was for').max(160),
  billNumber: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value ? value : undefined)),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function toCents(value: number) {
  return Math.round(Number(value) * 100);
}

function fromCents(cents: number) {
  return cents / 100;
}

/** Calendar day, allowing one UTC day of slack so a local "today" is accepted. */
function parsePaidDay(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (!match) throw AppError.badRequest('Payment date is invalid');
  const day = match[1]!;
  const latest = new Date();
  latest.setUTCDate(latest.getUTCDate() + 1);
  if (day > latest.toISOString().slice(0, 10)) {
    throw AppError.badRequest('Payment date cannot be in the future');
  }
  return new Date(`${day}T00:00:00.000Z`);
}

function personName(user: unknown) {
  if (!user || typeof user !== 'object') return null;
  const record = user as { firstName?: string; lastName?: string };
  const name = `${record.firstName ?? ''} ${record.lastName ?? ''}`.trim();
  return name || null;
}

/** Location-scoped grants only see their offices. An empty office list means every office. */
function scopedLocationIds(actor: TenantContext, permissionKey: string) {
  const grant = actor.permissions.get(permissionKey);
  if (!grant || grant.scope !== 'location' || actor.locationIds.length === 0) return null;
  return actor.locationIds;
}

export class VendorPaymentService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  async list(
    actor: TenantContext,
    vendorId: string,
    query: { method?: string; q?: string; locationId?: string },
    paging: PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'payments.view');
    this.permissionResolver.requirePermission(actor, 'vendors.view');
    const vendor = await this.loadVendor(vendorId, actor.organizationId);
    const scope = scopedLocationIds(actor, 'payments.view');
    this.permissionResolver.assertResourceAccess(actor, 'payments.view', {
      locationIds: scope ?? vendor.locationIds.map(String),
    });

    const base: Record<string, unknown> = {
      organizationId: vendor.organizationId,
      vendorId: vendor._id,
      deletedAt: null,
    };
    if (scope) base.locationId = { $in: scope.map((id) => toObjectId(id, 'locationId')) };

    const table: Record<string, unknown> = { ...base };
    if (query.method && (PAYMENT_METHOD_IDS as readonly string[]).includes(query.method)) {
      table.method = query.method;
    }
    if (query.locationId) {
      const officeId = String(toObjectId(query.locationId, 'locationId'));
      if (!vendor.locationIds.map(String).includes(officeId)) {
        throw AppError.badRequest('Choose an office this vendor supplies');
      }
      if (scope && !scope.includes(officeId)) {
        throw AppError.forbidden('Outside assigned locations');
      }
      table.locationId = toObjectId(officeId, 'locationId');
    }
    const search = query.q?.trim();
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      table.$or = [{ description: pattern }, { billNumber: pattern }, { note: pattern }];
    }

    const [page, paidAgg] = await Promise.all([
      paginate(
        VendorPaymentModel.find(table)
          .populate('recordedByUserId', 'firstName lastName')
          .sort({ paidAt: -1, createdAt: -1 })
          .lean(),
        table,
        paging,
      ),
      VendorPaymentModel.aggregate<{ paid: number }>([
        { $match: base },
        { $group: { _id: null, paid: { $sum: '$amount' } } },
      ]),
    ]);

    return {
      ...page,
      items: page.items.map((item) => this.present(item)),
      summary: { paid: fromCents(toCents(paidAgg[0]?.paid ?? 0)) },
    };
  }

  async record(actor: TenantContext, vendorId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'payments.record');
    this.permissionResolver.requirePermission(actor, 'vendors.view');
    const input = recordSchema.parse(raw);
    const vendor = await this.loadVendor(vendorId, actor.organizationId);
    const officeId = String(toObjectId(input.locationId, 'locationId'));
    if (!vendor.locationIds.map(String).includes(officeId)) {
      throw AppError.badRequest('Choose an office this vendor supplies');
    }
    this.permissionResolver.assertResourceAccess(actor, 'payments.record', { locationId: officeId });

    const location = await LocationModel.findOne({
      _id: toObjectId(officeId, 'locationId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .select('name')
      .lean();
    if (!location) throw AppError.badRequest('Choose an office this vendor supplies');

    const amountCents = toCents(input.amount);
    if (amountCents <= 0) throw AppError.badRequest('Amount must be greater than zero');
    const paidAt = parsePaidDay(input.paidAt);

    const payment = await VendorPaymentModel.create({
      organizationId: vendor.organizationId,
      vendorId: vendor._id,
      vendorName: vendor.name,
      locationId: location._id,
      locationName: location.name,
      amount: fromCents(amountCents),
      paidAt,
      method: input.method,
      description: input.description,
      billNumber: input.billNumber,
      note: input.note,
      recordedByUserId: actor.userId,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'vendor_payments.record',
      resourceType: 'vendor_payment',
      resourceId: String(payment._id),
      summary: `Recorded ${fromCents(amountCents).toFixed(2)} to ${vendor.name}`,
      metadata: {
        vendorId: String(vendor._id),
        vendorName: vendor.name,
        locationId: officeId,
        locationName: location.name,
        amount: fromCents(amountCents),
        paidAt: paidAt.toISOString().slice(0, 10),
        method: input.method,
        description: input.description,
        ...(input.billNumber ? { billNumber: input.billNumber } : {}),
        ...(input.note ? { note: input.note } : {}),
      },
    });

    const saved = await VendorPaymentModel.findById(payment._id)
      .populate('recordedByUserId', 'firstName lastName')
      .lean();
    if (!saved) throw AppError.internal('Payment could not be reloaded');
    return this.present(saved);
  }

  async void(actor: TenantContext, vendorId: string, paymentId: string) {
    this.permissionResolver.requirePermission(actor, 'payments.record');
    this.permissionResolver.requirePermission(actor, 'vendors.view');
    const payment = await VendorPaymentModel.findOne({
      _id: toObjectId(paymentId, 'paymentId'),
      vendorId: toObjectId(vendorId, 'vendorId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!payment) throw AppError.notFound('Payment not found');
    this.permissionResolver.assertResourceAccess(actor, 'payments.record', {
      locationId: String(payment.locationId),
    });

    const snapshot = {
      vendorId: String(payment.vendorId),
      vendorName: payment.vendorName,
      locationId: String(payment.locationId),
      locationName: payment.locationName,
      amount: Number(payment.amount),
      paidAt: payment.paidAt instanceof Date ? payment.paidAt.toISOString().slice(0, 10) : String(payment.paidAt),
      method: payment.method,
      description: payment.description,
      billNumber: payment.billNumber || undefined,
      note: payment.note || undefined,
      recordedByUserId: payment.recordedByUserId ? String(payment.recordedByUserId) : undefined,
    };
    payment.deletedAt = new Date();
    await payment.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'vendor_payments.void',
      resourceType: 'vendor_payment',
      resourceId: String(payment._id),
      summary: `Voided a vendor payment of ${snapshot.amount.toFixed(2)} to ${snapshot.vendorName}`,
      metadata: snapshot,
    });

    return { id: String(payment._id), deleted: true, voided: snapshot };
  }

  private async loadVendor(vendorId: string, organizationId: string) {
    const vendor = await VendorModel.findOne({
      _id: toObjectId(vendorId, 'vendorId'),
      organizationId,
      deletedAt: null,
    })
      .select('name locationIds organizationId')
      .lean();
    if (!vendor) throw AppError.notFound('Vendor not found');
    return vendor;
  }

  private present(item: unknown) {
    const row = item as {
      _id: Types.ObjectId;
      vendorId: Types.ObjectId;
      vendorName: string;
      locationId: Types.ObjectId;
      locationName: string;
      amount: number;
      paidAt: Date;
      method?: string;
      description: string;
      billNumber?: string;
      note?: string;
      createdAt?: Date;
      recordedByUserId?: unknown;
    };
    return {
      _id: String(row._id),
      vendorId: String(row.vendorId),
      vendorName: row.vendorName,
      locationId: String(row.locationId),
      locationName: row.locationName,
      amount: row.amount,
      paidAt: row.paidAt,
      method: row.method || undefined,
      description: row.description,
      billNumber: row.billNumber || undefined,
      note: row.note || undefined,
      createdAt: row.createdAt,
      recordedByName: personName(row.recordedByUserId),
    };
  }
}
