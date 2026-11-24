import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { createAuthMiddleware, requireTenant } from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { paramId } from '../../../shared/http/params.js';

export function createFileRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);
  router.use(auth, requireTenant);

  router.get(
    '/:fileId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const { file, buffer } = await container.fileService.open(req.tenant!, paramId(req, 'fileId'));
      const filename = file.originalName.replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Content-Length', buffer.length);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      res.send(buffer);
    }),
  );

  return router;
}
