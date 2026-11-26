import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import { createAuthMiddleware, requireTenant } from '../../../shared/http/authMiddleware.js';
import { readPageQuery } from '../../../shared/http/pagination.js';
import { paramId } from '../../../shared/http/params.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';

export function createPaymentRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
      const payments = await container.paymentService.list(
        req.tenant!,
        { clientId, projectId },
        readPageQuery(req.query),
      );
      return ok(res, payments);
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const payment = await container.paymentService.record(req.tenant!, req.body);
      return created(res, payment);
    }),
  );

  router.delete(
    '/:paymentId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.paymentService.void(req.tenant!, paramId(req, 'paymentId'));
      return ok(res, result);
    }),
  );

  return router;
}
