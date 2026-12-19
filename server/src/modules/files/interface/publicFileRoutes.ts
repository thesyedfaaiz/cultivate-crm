import { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { paramId } from '../../../shared/http/params.js';
import { verifyEmailMediaToken } from '../domain/emailMediaToken.js';

export function createPublicFileRoutes(container: AppContainer) {
  const router = Router();

  router.get(
    '/email-media/:fileId',
    asyncHandler(async (req, res) => {
      const fileId = paramId(req, 'fileId');
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      if (!token) {
        res.status(401).json({ success: false, error: { message: 'Missing token' } });
        return;
      }

      const { organizationId } = verifyEmailMediaToken(token, fileId);
      const { file, buffer } = await container.fileService.openSharedEmailMedia(
        organizationId,
        fileId,
      );
      const filename = file.originalName.replace(/["\r\n]/g, '');
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Content-Length', buffer.length);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      res.send(buffer);
    }),
  );

  return router;
}