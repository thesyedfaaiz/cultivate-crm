import express, { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import { createAuthMiddleware, requireTenant } from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';
import { readPageQuery } from '../../../shared/http/pagination.js';
import { isUploadBody, readRawUpload } from '../../../shared/http/rawUpload.js';

function headerValue(req: AuthenticatedRequest, name: string) {
  const raw = req.header(name) || '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export function createDrawingRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);
  router.use(auth, requireTenant);

  router.get(
    '/dashboard',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const dashboard = await container.drawingService.dashboard(req.tenant!);
      return ok(res, dashboard);
    }),
  );

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawings = await container.drawingService.list(req.tenant!, {
        projectId: typeof req.query.projectId === 'string' ? req.query.projectId : undefined,
        contractId: typeof req.query.contractId === 'string' ? req.query.contractId : undefined,
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        ...readPageQuery(req.query),
      });
      return ok(res, drawings);
    }),
  );

  router.post(
    '/',
    express.raw({ type: isUploadBody, limit: '12mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.create(
        req.tenant!,
        {
          projectId: headerValue(req, 'x-project-id') || undefined,
          contractId: headerValue(req, 'x-contract-id') || undefined,
        },
        {
          type: headerValue(req, 'x-drawing-type'),
          name: headerValue(req, 'x-drawing-name'),
          dueDate: headerValue(req, 'x-due-date') || undefined,
          note: headerValue(req, 'x-note') || undefined,
        },
        readRawUpload(req),
      );
      return created(res, drawing);
    }),
  );

  router.get(
    '/:drawingId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.getById(req.tenant!, paramId(req, 'drawingId'));
      return ok(res, drawing);
    }),
  );

  router.patch(
    '/:drawingId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.update(
        req.tenant!,
        paramId(req, 'drawingId'),
        req.body,
      );
      return ok(res, drawing);
    }),
  );

  router.post(
    '/:drawingId/versions',
    express.raw({ type: isUploadBody, limit: '12mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.addVersion(
        req.tenant!,
        paramId(req, 'drawingId'),
        headerValue(req, 'x-note'),
        readRawUpload(req),
      );
      return created(res, drawing);
    }),
  );

  router.post(
    '/:drawingId/approve',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.approve(req.tenant!, paramId(req, 'drawingId'));
      return ok(res, drawing);
    }),
  );

  router.post(
    '/:drawingId/revision',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.requestRevision(
        req.tenant!,
        paramId(req, 'drawingId'),
        req.body,
      );
      return ok(res, drawing);
    }),
  );

  router.post(
    '/:drawingId/comments',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const drawing = await container.drawingService.addComment(
        req.tenant!,
        paramId(req, 'drawingId'),
        req.body,
      );
      return ok(res, drawing);
    }),
  );

  return router;
}
