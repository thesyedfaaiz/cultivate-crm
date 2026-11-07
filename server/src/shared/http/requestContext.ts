import type { Request } from 'express';
import type { TenantContext } from '../../modules/access/application/PermissionResolver.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionId?: string;
  organizationId?: string;
  tenant?: TenantContext;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      sessionId?: string;
      organizationId?: string;
      tenant?: TenantContext;
    }
  }
}
