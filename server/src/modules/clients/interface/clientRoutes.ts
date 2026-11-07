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

export function createClientRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const clients = await container.clientService.list(req.tenant!, req.query);
      return ok(res, clients);
    }),
  );

  router.get(
    '/summary',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const summary = await container.clientService.summary(req.tenant!);
      return ok(res, summary);
    }),
  );

  router.get(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.getById(req.tenant!, paramId(req, 'clientId'));
      return ok(res, client);
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.create(req.tenant!, req.body);
      return created(res, client);
    }),
  );

  router.patch(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.update(
        req.tenant!,
        paramId(req, 'clientId'),
        req.body,
      );
      return ok(res, client);
    }),
  );

  router.delete(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.clientService.softDelete(
        req.tenant!,
        paramId(req, 'clientId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
