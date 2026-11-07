import { AuditLogModel } from '../infrastructure/AuditLogModel.js';

export interface AuditEntryInput {
  organizationId?: string;
  actorUserId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export class AuditService {
  async record(input: AuditEntryInput) {
    await AuditLogModel.create({
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      summary: input.summary,
      metadata: input.metadata,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }

  async listForOrganization(organizationId: string, limit = 50) {
    return AuditLogModel.find({ organizationId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('actorUserId', 'firstName lastName email')
      .lean();
  }
}
