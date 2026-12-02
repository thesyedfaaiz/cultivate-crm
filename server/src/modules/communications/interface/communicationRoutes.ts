import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { ok } from '../../../shared/http/ApiResponse.js';
import { createAuthMiddleware, requireTenant } from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';
import { readPageQuery } from '../../../shared/http/pagination.js';

export function createCommunicationRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);
  router.use(auth, requireTenant);

  router.get(
    '/templates',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const templates = await container.communicationService.listTemplates(req.tenant!);
      return ok(res, templates);
    }),
  );

  router.patch(
    '/templates/:templateId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const template = await container.communicationService.updateTemplate(
        req.tenant!,
        paramId(req, 'templateId'),
        req.body,
      );
      return ok(res, template);
    }),
  );

  router.get(
    '/log',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const audience =
        req.query.audience === 'client' || req.query.audience === 'staff'
          ? req.query.audience
          : undefined;
      const log = await container.communicationService.listLog(req.tenant!, {
        ...readPageQuery(req.query),
        audience,
      });
      return ok(res, log);
    }),
  );

  router.get(
    '/log/:logId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const entry = await container.communicationService.getLogById(
        req.tenant!,
        paramId(req, 'logId'),
      );
      return ok(res, entry);
    }),
  );

  return router;
}
