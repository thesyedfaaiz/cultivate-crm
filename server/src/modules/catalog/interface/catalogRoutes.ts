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

export function createCatalogRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/services',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const services = await container.catalogService.listServices(req.tenant!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        activeOnly: req.query.activeOnly !== 'false',
      });
      return ok(res, services);
    }),
  );

  router.get(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.getService(
        req.tenant!,
        paramId(req, 'serviceId'),
      );
      return ok(res, service);
    }),
  );

  router.post(
    '/services',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.createService(req.tenant!, req.body);
      return created(res, service);
    }),
  );

  router.patch(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.updateService(
        req.tenant!,
        paramId(req, 'serviceId'),
        req.body,
      );
      return ok(res, service);
    }),
  );

  router.delete(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.catalogService.archiveService(
        req.tenant!,
        paramId(req, 'serviceId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
