import express, { Router } from 'express';
import type { AppContainer } from '../../../container.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { created, ok } from '../../../shared/http/ApiResponse.js';
import {
  createAuthMiddleware,
  requireTenant,
} from '../../../shared/http/authMiddleware.js';
import type { AuthenticatedRequest } from '../../../shared/http/requestContext.js';
import { readPageQuery } from '../../../shared/http/pagination.js';
import { isUploadBody, readRawUpload } from '../../../shared/http/rawUpload.js';
import { paramId } from '../../../shared/http/params.js';

function decodeDocumentName(value: string | undefined) {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function createClientRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const clients = await container.clientService.list(req.tenant!, req.query);
      return ok(res, clients);
    }),
  );

  router.get(
    '/summary',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const summary = await container.clientService.summary(req.tenant!);
      return ok(res, summary);
    }),
  );

  router.get(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.getById(req.tenant!, paramId(req, 'clientId'));
      return ok(res, client);
    }),
  );

  router.get('/:clientId/portal-access', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.clientPortalInviteService.status(req.tenant!, paramId(req, 'clientId')))));
  router.post('/:clientId/portal-invites', asyncHandler(async (req: AuthenticatedRequest, res) => created(res, await container.clientPortalInviteService.invite(req.tenant!, paramId(req, 'clientId')))));
  router.delete('/:clientId/portal-invites/:inviteId', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.clientPortalInviteService.revoke(req.tenant!, paramId(req, 'clientId'), paramId(req, 'inviteId')))));
  router.post('/:clientId/portal-memberships/:membershipId/disable', asyncHandler(async (req: AuthenticatedRequest, res) => ok(res, await container.clientPortalInviteService.disable(req.tenant!, paramId(req, 'clientId'), paramId(req, 'membershipId')))));

  router.post(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.create(req.tenant!, req.body);
      return created(res, client);
    }),
  );

  router.patch(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const client = await container.clientService.update(
        req.tenant!,
        paramId(req, 'clientId'),
        req.body,
      );
      return ok(res, client);
    }),
  );

  router.delete(
    '/:clientId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.clientService.softDelete(
        req.tenant!,
        paramId(req, 'clientId'),
      );
      return ok(res, result);
    }),
  );

  router.get(
    '/:clientId/documents',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const documents = await container.clientDocumentService.list(
        req.tenant!,
        paramId(req, 'clientId'),
        {
          ...readPageQuery(req.query),
          projectId: typeof req.query.projectId === 'string' ? req.query.projectId : undefined,
          contractId: typeof req.query.contractId === 'string' ? req.query.contractId : undefined,
          category: typeof req.query.category === 'string' ? req.query.category : undefined,
          unassigned: req.query.unassigned === 'true' || req.query.unassigned === '1',
        },
      );
      return ok(res, documents);
    }),
  );

  router.post(
    '/:clientId/documents/upload',
    express.raw({ type: isUploadBody, limit: '12mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const document = await container.clientDocumentService.createFromFile(
        req.tenant!,
        paramId(req, 'clientId'),
        readRawUpload(req),
        {
          name: decodeDocumentName(req.header('x-document-name')),
          note: decodeDocumentName(req.header('x-document-note')),
          category: decodeDocumentName(req.header('x-document-category')),
          contractId: decodeDocumentName(req.header('x-document-contract-id')),
          projectId: decodeDocumentName(req.header('x-document-project-id')),
        },
      );
      return created(res, document);
    }),
  );

  router.post(
    '/:clientId/documents',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const document = await container.clientDocumentService.create(
        req.tenant!,
        paramId(req, 'clientId'),
        req.body,
      );
      return created(res, document);
    }),
  );

  router.post(
    '/:clientId/documents/:documentId/file',
    express.raw({ type: isUploadBody, limit: '12mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const document = await container.clientDocumentService.attachFile(
        req.tenant!,
        paramId(req, 'clientId'),
        paramId(req, 'documentId'),
        readRawUpload(req),
        {
          name: decodeDocumentName(req.header('x-document-name')),
          note: decodeDocumentName(req.header('x-document-note')),
          category: decodeDocumentName(req.header('x-document-category')),
          contractId: decodeDocumentName(req.header('x-document-contract-id')),
          projectId: decodeDocumentName(req.header('x-document-project-id')),
        },
      );
      return ok(res, document);
    }),
  );

  router.patch(
    '/:clientId/documents/:documentId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const document = await container.clientDocumentService.update(
        req.tenant!,
        paramId(req, 'clientId'),
        paramId(req, 'documentId'),
        req.body,
      );
      return ok(res, document);
    }),
  );

  router.delete(
    '/:clientId/documents/:documentId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.clientDocumentService.remove(
        req.tenant!,
        paramId(req, 'clientId'),
        paramId(req, 'documentId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
