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
import { readPageQuery } from '../../../shared/http/pagination.js';

export function createQuoteRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/settings',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const settings = await container.quoteService.getSettings(req.tenant!);
      return ok(res, settings);
    }),
  );

  router.post(
    '/scope-services',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const suggestion = await container.suggestQuoteServices.suggest(req.tenant!, req.body);
      return ok(res, suggestion);
    }),
  );

  router.post(
    '/preview',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const preview = await container.quoteService.preview(req.tenant!, req.body);
      return ok(res, preview);
    }),
  );

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quotes = await container.quoteService.list(req.tenant!, {
        clientId: typeof req.query.clientId === 'string' ? req.query.clientId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
        unassigned: req.query.unassigned === 'true' || req.query.unassigned === '1',
        ...readPageQuery(req.query),
      });
      return ok(res, quotes);
    }),
  );

  router.get(
    '/:quoteId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quote = await container.quoteService.getById(req.tenant!, paramId(req, 'quoteId'));
      return ok(res, quote);
    }),
  );

  router.get(
    '/:quoteId/pdf',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quoteId = paramId(req, 'quoteId');
      const quote = await container.quoteService.getById(req.tenant!, quoteId);
      const pdf = await container.quotePdfService.buildClientPdf(req.tenant!, quoteId);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${quote.quoteNumber || 'quote'}.pdf"`,
      );
      return res.send(pdf);
    }),
  );

  router.post(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quote = await container.quoteService.create(req.tenant!, req.body);
      return created(res, quote);
    }),
  );

  router.patch(
    '/:quoteId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quote = await container.quoteService.update(
        req.tenant!,
        paramId(req, 'quoteId'),
        req.body,
      );
      return ok(res, quote);
    }),
  );

  router.post(
    '/:quoteId/decide',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quote = await container.quoteService.decide(
        req.tenant!,
        paramId(req, 'quoteId'),
        req.body,
      );
      return ok(res, quote);
    }),
  );

  router.post(
    '/:quoteId/send',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.quoteService.markSent(req.tenant!, paramId(req, 'quoteId'));
      return ok(res, result);
    }),
  );

  router.delete(
    '/:quoteId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.quoteService.softDelete(
        req.tenant!,
        paramId(req, 'quoteId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
