import express, { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import {
  createAuthMiddleware,
  requireTenant,
} from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';
import { readPageQuery } from '../../../shared/http/pagination.js';
import { readRawUpload } from '../../../shared/http/rawUpload.js';

export function createContractRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contracts = await container.contractService.list(req.tenant!, {
        clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
        quoteId: typeof req.query.quoteId === 'string' ? req.query.quoteId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
        ...readPageQuery(req.query),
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

  router.post(
    '/:contractId/files',
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
      limit: '12mb',
    }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.addFile(
        req.tenant!,
        paramId(req, 'contractId'),
        readRawUpload(req),
      );
      return created(res, contract);
    }),
  );

  router.delete(
    '/:contractId/files/:fileId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const contract = await container.contractService.removeFile(
        req.tenant!,
        paramId(req, 'contractId'),
        paramId(req, 'fileId'),
      );
      return ok(res, contract);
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
