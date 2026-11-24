import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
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

  async listForOrganization(organizationId: string, paging: PageQuery) {
    const filter = { organizationId };
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [page, last24h, actors, actions] = await Promise.all([
      paginate(
        AuditLogModel.find(filter)
          .sort({ createdAt: -1 })
          .populate('actorUserId', 'firstName lastName email')
          .lean(),
        filter,
        paging,
      ),
      AuditLogModel.countDocuments({ organizationId, createdAt: { $gte: since } }),
      AuditLogModel.distinct('actorUserId', { organizationId }),
      AuditLogModel.distinct('action', { organizationId }),
    ]);
    return {
      ...page,
      counts: { last24h, actors: actors.length, actions: actions.length },
    };
  }
}
