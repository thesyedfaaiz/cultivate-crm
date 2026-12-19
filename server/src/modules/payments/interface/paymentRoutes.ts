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
    '/finance/summary',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
      const summary = await container.financeService.summary(req.tenant!, {
        from: text(req.query.from),
        to: text(req.query.to),
        locationId: text(req.query.locationId),
        clientId: text(req.query.clientId),
        projectId: text(req.query.projectId),
        kind: text(req.query.kind),
        q: text(req.query.q),
      });
      return ok(res, summary);
    }),
  );

  router.get(
    '/finance/ledger',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
      const ledger = await container.financeService.ledger(
        req.tenant!,
        {
          from: text(req.query.from),
          to: text(req.query.to),
          locationId: text(req.query.locationId),
          clientId: text(req.query.clientId),
          projectId: text(req.query.projectId),
          kind: text(req.query.kind),
          q: text(req.query.q),
        },
        readPageQuery(req.query),
      );
      return ok(res, ledger);
    }),
  );

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
      const clientId = text(req.query.clientId);
      const projectId = text(req.query.projectId);
      const payments = await container.paymentService.list(
        req.tenant!,
        {
          clientId,
          projectId,
          direction: text(req.query.direction),
          method: text(req.query.method),
          partnerType: text(req.query.partnerType),
          trade: text(req.query.trade),
          q: text(req.query.q),
        },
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

  router.get(
    '/vendors/:vendorId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
      const payments = await container.vendorPaymentService.list(
        req.tenant!,
        paramId(req, 'vendorId'),
        {
          method: text(req.query.method),
          q: text(req.query.q),
          locationId: text(req.query.locationId),
        },
        readPageQuery(req.query),
      );
      return ok(res, payments);
    }),
  );

  router.post(
    '/vendors/:vendorId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const payment = await container.vendorPaymentService.record(
        req.tenant!,
        paramId(req, 'vendorId'),
        req.body,
      );
      return created(res, payment);
    }),
  );

  router.delete(
    '/vendors/:vendorId/:paymentId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.vendorPaymentService.void(
        req.tenant!,
        paramId(req, 'vendorId'),
        paramId(req, 'paymentId'),
      );
      return ok(res, result);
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
