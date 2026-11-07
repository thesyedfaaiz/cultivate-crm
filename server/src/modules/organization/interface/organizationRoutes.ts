import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import {
  createAuthMiddleware,
  requireTenant,
} from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';

export function createOrganizationRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organization = await container.organizationService.getOrganization(req.tenant!);
      return ok(res, organization);
    }),
  );

  router.patch(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organization = await container.organizationService.updateOrganization(
        req.tenant!,
        req.body,
      );
      return ok(res, organization);
    }),
  );

  router.get(
    '/locations',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const locations = await container.organizationService.listLocations(req.tenant!);
      return ok(res, locations);
    }),
  );

  router.post(
    '/locations',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const location = await container.organizationService.createLocation(req.tenant!, req.body);
      return created(res, location);
    }),
  );

  router.patch(
    '/locations/:locationId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const location = await container.organizationService.updateLocation(
        req.tenant!,
        paramId(req, 'locationId'),
        req.body,
      );
      return ok(res, location);
    }),
  );

  router.get(
    '/divisions',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const divisions = await container.organizationService.listDivisions(req.tenant!);
      return ok(res, divisions);
    }),
  );

  return router;
}
