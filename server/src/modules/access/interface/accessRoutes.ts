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

export function createAccessRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/permissions',
    asyncHandler(async (_req, res) => {
      return ok(res, container.accessService.listPermissions());
    }),
  );

  router.get(
    '/roles',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      container.permissionResolver.requirePermission(req.tenant!, 'roles.view');
      const roles = await container.accessService.listRoles(req.organizationId!);
      return ok(res, roles);
    }),
  );

  router.post(
    '/roles',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const role = await container.accessService.createCustomRole(req.tenant!, req.body);
      return created(res, role);
    }),
  );

  router.patch(
    '/roles/:roleId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const role = await container.accessService.updateRole(
        req.tenant!,
        paramId(req, 'roleId'),
        req.body,
      );
      return ok(res, role);
    }),
  );

  router.delete(
    '/roles/:roleId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.accessService.deleteRole(req.tenant!, paramId(req, 'roleId'));
      return ok(res, result);
    }),
  );

  router.get(
    '/members',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const members = await container.accessService.listMembers(
        req.tenant!,
        readPageQuery(req.query),
      );
      return ok(res, members);
    }),
  );

  router.get(
    '/assignees',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const members = await container.accessService.listAssignees(req.tenant!);
      return ok(res, members);
    }),
  );

  router.patch(
    '/members/:membershipId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const membership = await container.accessService.updateMembership(
        req.tenant!,
        paramId(req, 'membershipId'),
        req.body,
      );
      return ok(res, membership);
    }),
  );

  router.get(
    '/invites',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const invites = await container.accessService.listInvites(
        req.tenant!,
        readPageQuery(req.query),
      );
      return ok(res, invites);
    }),
  );

  router.post(
    '/invites',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const invite = await container.accessService.inviteMember(req.tenant!, req.body);
      return created(res, invite);
    }),
  );

  router.get(
    '/approval-limits',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const limits = await container.accessService.listApprovalLimits(req.tenant!);
      return ok(res, limits);
    }),
  );

  router.put(
    '/approval-limits',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const limit = await container.accessService.upsertApprovalLimit(req.tenant!, req.body);
      return ok(res, limit);
    }),
  );

  router.get(
    '/approvals',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const resourceType =
        typeof req.query.resourceType === 'string' ? req.query.resourceType : undefined;
      const approvals = await container.accessService.listApprovals(
        req.tenant!,
        status,
        readPageQuery(req.query),
        resourceType,
      );
      return ok(res, approvals);
    }),
  );

  router.post(
    '/approvals/:approvalId/decide',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const approval = await container.accessService.decideApproval(
        req.tenant!,
        paramId(req, 'approvalId'),
        req.body,
      );
      return ok(res, approval);
    }),
  );

  router.get(
    '/audit',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      container.permissionResolver.requirePermission(req.tenant!, 'audit.view');
      const entries = await container.auditService.listForOrganization(
        req.organizationId!,
        readPageQuery(req.query),
      );
      return ok(res, entries);
    }),
  );

  return router;
}
