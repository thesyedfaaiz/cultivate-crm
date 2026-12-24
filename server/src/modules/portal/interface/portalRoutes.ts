import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { ok } from '../../../shared/http/ApiResponse.js';
import { createAuthMiddleware, requireTenant, requirePermission } from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';

export function createPortalRoutes(container: AppContainer) {
  const router = Router();
  router.use(createAuthMiddleware(container.permissionResolver), requireTenant, requirePermission('portal.access'));
  router.use((req: AuthenticatedRequest, _res, next) => { try { container.permissionResolver.requirePortalActor(req.tenant!); next(); } catch (error) { next(error); } });
  router.get('/home', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.home(req.tenant!))));
  router.get('/projects', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.projects(req.tenant!))));
  router.get('/projects/:projectId', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.projectDetail(req.tenant!, paramId(req, 'projectId')))));
  router.get('/projects/:projectId/timeline', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.timeline(req.tenant!, paramId(req, 'projectId')))));
  router.get('/contracts/:contractId', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.contract(req.tenant!, paramId(req, 'contractId')))));
  router.get('/documents', asyncHandler(async (req: AuthenticatedRequest, res) => { const requestedPage = Number(req.query.page); const requestedLimit = Number(req.query.limit); const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(100000, requestedPage) : 1; const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(100, requestedLimit) : 20; return ok(res, await container.portalService.documents(req.tenant!, page, limit, typeof req.query.projectId === 'string' ? req.query.projectId : undefined)); }));
  router.get('/payments/summary', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.portalService.payments(req.tenant!))));
  router.get('/files/:fileId', asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { file, buffer } = await container.fileService.openForPortal(req.tenant!, paramId(req, 'fileId'));
    const filename = file.originalName.replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }));
  return router;
}
