import type { NextFunction, Response } from 'express';
import { verifyAccessToken } from '../../infrastructure/security/tokens.js';
import { PermissionResolver } from '../../modules/access/application/PermissionResolver.js';
import { AppError } from '../errors/AppError.js';
import type { AuthenticatedRequest } from './requestContext.js';

export function createAuthMiddleware(permissionResolver: PermissionResolver) {
  return async function authMiddleware(
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction,
  ) {
    try {
      // Staff routers retain their own auth middleware; reuse the context set by
      // the API boundary so one request does not repeat tenant DB lookups.
      if (req.userId && req.organizationId && req.tenant) return next();
      const header = req.headers.authorization;
      const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
      if (!token) {
        throw AppError.unauthorized();
      }

      const payload = verifyAccessToken(token);
      req.userId = payload.sub;
      req.sessionId = payload.sid;

      const organizationId =
        (req.headers['x-organization-id'] as string | undefined) ||
        (req.query.organizationId as string | undefined);

      if (organizationId) {
        req.organizationId = organizationId;
        req.tenant = await permissionResolver.buildTenantContext(payload.sub, organizationId);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireTenant(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  if (!req.tenant || !req.organizationId) {
    return next(AppError.badRequest('x-organization-id header is required'));
  }
  return next();
}

export function requireStaff(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  if (req.tenant?.memberKind !== 'staff') return next(AppError.forbidden('Staff access required'));
  return next();
}

export function requirePermission(permissionKey: string) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.tenant) {
      return next(AppError.unauthorized());
    }
    if (!req.tenant.permissions.has(permissionKey)) {
      return next(AppError.forbidden(`Missing permission: ${permissionKey}`));
    }
    return next();
  };
}
