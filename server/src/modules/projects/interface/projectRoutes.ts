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
import { isUploadBody, readRawUpload } from '../../../shared/http/rawUpload.js';

export function createProjectRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const projects = await container.projectService.list(req.tenant!, {
        clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
        contractId: typeof req.query.contractId === 'string' ? req.query.contractId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        workType: typeof req.query.workType === 'string' ? req.query.workType : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
        ...readPageQuery(req.query),
      });
      return ok(res, projects);
    }),
  );

  router.get(
    '/:projectId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.getById(
        req.tenant!,
        paramId(req, 'projectId'),
      );
      return ok(res, project);
    }),
  );

  router.post(
    '/from-contract',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.createFromContract(req.tenant!, req.body);
      return created(res, project);
    }),
  );

  router.patch(
    '/:projectId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.update(
        req.tenant!,
        paramId(req, 'projectId'),
        req.body,
      );
      return ok(res, project);
    }),
  );

  router.patch(
    '/:projectId/services/:serviceId/actual-cost',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.updateServiceActualCost(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        req.body,
      );
      return ok(res, project);
    }),
  );

  router.post(
    '/:projectId/services/:serviceId/stages',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.addStage(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        req.body,
      );
      return created(res, project);
    }),
  );

  router.put(
    '/:projectId/services/:serviceId/stages/reorder',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.reorderStages(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        req.body,
      );
      return ok(res, project);
    }),
  );

  router.patch(
    '/:projectId/services/:serviceId/stages/:stageId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.updateStage(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        paramId(req, 'stageId'),
        req.body,
      );
      return ok(res, project);
    }),
  );

  router.delete(
    '/:projectId/services/:serviceId/stages/:stageId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.deleteStage(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        paramId(req, 'stageId'),
      );
      return ok(res, project);
    }),
  );

  router.post(
    '/:projectId/services/:serviceId/stages/:stageId/photos',
    express.raw({ type: isUploadBody, limit: '40mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.addStagePhoto(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        paramId(req, 'stageId'),
        readRawUpload(req),
      );
      return created(res, project);
    }),
  );

  router.delete(
    '/:projectId/services/:serviceId/stages/:stageId/photos/:photoId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.removeStagePhoto(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'serviceId'),
        paramId(req, 'stageId'),
        paramId(req, 'photoId'),
      );
      return ok(res, project);
    }),
  );

  router.post(
    '/:projectId/punch-list',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.addPunchItem(
        req.tenant!,
        paramId(req, 'projectId'),
        req.body,
      );
      return created(res, project);
    }),
  );

  router.patch(
    '/:projectId/punch-list/:itemId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.updatePunchItem(
        req.tenant!,
        paramId(req, 'projectId'),
        paramId(req, 'itemId'),
        req.body,
      );
      return ok(res, project);
    }),
  );

  router.post(
    '/:projectId/close',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const project = await container.projectService.closeProject(
        req.tenant!,
        paramId(req, 'projectId'),
      );
      return ok(res, project);
    }),
  );

  router.delete(
    '/:projectId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.projectService.softDelete(
        req.tenant!,
        paramId(req, 'projectId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
