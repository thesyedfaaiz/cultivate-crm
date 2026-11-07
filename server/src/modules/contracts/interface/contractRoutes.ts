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

export function createContractRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contracts = await container.contractService.list(req.tenant!, {
        clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
      });
      return ok(res, contracts);
    }),
  );

  router.get(
    '/:contractId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.getById(
        req.tenant!,
        paramId(req, 'contractId'),
      );
      return ok(res, contract);
    }),
  );

  router.post(
    '/from-quote',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.createFromQuote(req.tenant!, req.body);
      return created(res, contract);
    }),
  );

  router.patch(
    '/:contractId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.update(
        req.tenant!,
        paramId(req, 'contractId'),
        req.body,
      );
      return ok(res, contract);
    }),
  );

  router.post(
    '/:contractId/change-orders',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.addChangeOrder(
        req.tenant!,
        paramId(req, 'contractId'),
        req.body,
      );
      return created(res, contract);
    }),
  );

  router.delete(
    '/:contractId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.contractService.softDelete(
        req.tenant!,
        paramId(req, 'contractId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
