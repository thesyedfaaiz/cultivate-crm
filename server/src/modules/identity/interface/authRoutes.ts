import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import {
  createAuthMiddleware,
  requireTenant,
} from '../../../shared/http/authMiddleware.js';
import { env } from '../../../config/env.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';

function setRefreshCookie(res: import('express').Response, refreshToken: string) {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: import('express').Response) {
  res.clearCookie('refreshToken', { path: '/api/auth' });
}

export function createAuthRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.post(
    '/signup',
    asyncHandler(async (req, res) => {
      const result = await container.authService.signup(req.body, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      setRefreshCookie(res, result.tokens.refreshToken);
      return created(res, {
        user: result.user,
        organization: result.organization,
        membership: result.membership,
        permissions: result.permissions,
        locations: result.locations,
        memberships: result.memberships,
        accessToken: result.tokens.accessToken,
      });
    }),
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const result = await container.authService.login(req.body, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      setRefreshCookie(res, result.tokens.refreshToken);
      return ok(res, {
        user: result.user,
        organization: result.organization,
        membership: result.membership,
        permissions: result.permissions,
        locations: result.locations,
        memberships: result.memberships,
        accessToken: result.tokens.accessToken,
      });
    }),
  );

  router.post(
    '/refresh',
    asyncHandler(async (req, res) => {
      const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      if (!refreshToken) {
        return res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Refresh token missing' },
        });
      }
      const result = await container.authService.refresh(refreshToken, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      setRefreshCookie(res, result.tokens.refreshToken);
      return ok(res, {
        user: result.user,
        organization: result.organization,
        membership: result.membership,
        permissions: result.permissions,
        locations: result.locations,
        memberships: result.memberships,
        accessToken: result.tokens.accessToken,
      });
    }),
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      await container.authService.logout(refreshToken);
      clearRefreshCookie(res);
      return ok(res, { message: 'Signed out' });
    }),
  );

  router.get(
    '/me',
    auth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organizationId =
        (req.headers['x-organization-id'] as string | undefined) ||
        (req.query.organizationId as string | undefined);
      const session = await container.authService.me(req.userId!, organizationId);
      return ok(res, session);
    }),
  );

  router.post(
    '/switch-organization',
    auth,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organizationId = req.body?.organizationId as string;
      const session = await container.authService.switchOrganization(req.userId!, organizationId, req.sessionId);
      return ok(res, session);
    }),
  );

  router.post(
    '/forgot-password',
    asyncHandler(async (req, res) => {
      const result = await container.authService.forgotPassword(req.body);
      return ok(res, result);
    }),
  );

  router.post(
    '/reset-password',
    asyncHandler(async (req, res) => {
      const result = await container.authService.resetPassword(req.body);
      return ok(res, result);
    }),
  );

  router.post(
    '/accept-invite',
    asyncHandler(async (req, res) => {
      const result = await container.authService.acceptInvite(req.body, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
      });
      setRefreshCookie(res, result.tokens.refreshToken);
      return ok(res, {
        user: result.user,
        organization: result.organization,
        membership: result.membership,
        permissions: result.permissions,
        locations: result.locations,
        memberships: result.memberships,
        accessToken: result.tokens.accessToken,
      });
    }),
  );

  // Convenience: authenticated tenant probe
  router.get(
    '/session',
    auth,
    requireTenant,
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      return ok(res, {
        userId: req.userId,
        organizationId: req.organizationId,
        permissions: container.permissionResolver.toSerializablePermissions(req.tenant!),
        membership: {
          id: req.tenant!.membershipId,
          isOwner: req.tenant!.isOwner,
          roleIds: req.tenant!.roleIds,
          locationIds: req.tenant!.locationIds,
        },
      });
    }),
  );

  return router;
}
