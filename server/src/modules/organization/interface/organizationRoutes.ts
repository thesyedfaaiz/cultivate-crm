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
import { geocoder } from '../../../infrastructure/geocoding/Geocoder.js';

export function createOrganizationRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organization = await container.organizationService.getOrganization(req.tenant!);
      return ok(res, organization);
    }),
  );

  router.post(
    '/logo',
    express.raw({ type: ['image/png', 'image/jpeg'], limit: '2mb' }),
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Upload a PNG or JPEG logo' },
        });
      }
      const organization = await container.organizationService.setLogo(
        req.tenant!,
        req.header('content-type')?.split(';')[0]?.trim() || '',
        req.body,
      );
      return ok(res, organization);
    }),
  );

  router.delete(
    '/logo',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organization = await container.organizationService.clearLogo(req.tenant!);
      return ok(res, organization);
    }),
  );

  router.patch(
    '/',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const organization = await container.organizationService.updateOrganization(
        req.tenant!,
        req.body,
      );
      return ok(res, organization);
    }),
  );

  router.get(
    '/locations',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const locations = await container.organizationService.listLocations(req.tenant!);
      return ok(res, locations);
    }),
  );

  router.post(
    '/locations',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const location = await container.organizationService.createLocation(req.tenant!, req.body);
      return created(res, location);
    }),
  );

  router.patch(
    '/locations/:locationId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const location = await container.organizationService.updateLocation(
        req.tenant!,
        paramId(req, 'locationId'),
        req.body,
      );
      return ok(res, location);
    }),
  );

  router.delete(
    '/locations/:locationId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.organizationService.deleteLocation(
        req.tenant!,
        paramId(req, 'locationId'),
      );
      return ok(res, result);
    }),
  );

  /**
   * Address lookup for the map picker. Proxied so the provider, its rate limit,
   * and its identifying header stay on the server rather than in every browser tab.
   */
  router.get(
    '/geocode/suggest',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const hits = await geocoder.suggest(query);
      return ok(res, hits);
    }),
  );

  router.get(
    '/geocode',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const read = (key: string) => (typeof req.query[key] === 'string' ? req.query[key] : '');
      const hit = await geocoder.locate({
        street: read('street'),
        city: read('city'),
        state: read('state'),
        postalCode: read('postalCode'),
        country: read('country'),
      });
      return ok(res, hit);
    }),
  );

  router.get(
    '/divisions',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const divisions = await container.organizationService.listDivisions(req.tenant!);
      return ok(res, divisions);
    }),
  );

  return router;
}
