import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { ok } from '../../../shared/http/ApiResponse.js';
import { createAuthMiddleware, requireTenant } from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';

export function createReportRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/location-scorecards',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const text = (value: unknown) =>
        typeof value === 'string' && value.trim() ? value.trim() : undefined;
      const data = await container.locationScorecardService.locationScorecards(req.tenant!, {
        locationId: text(req.query.locationId),
        from: text(req.query.from),
        to: text(req.query.to),
      });
      return ok(res, data);
    }),
  );

  return router;
}