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

export function createCatalogRoutes(container: AppContainer) {
  const router = Router();
  const auth = createAuthMiddleware(container.permissionResolver);

  router.use(auth, requireTenant);

  router.get(
    '/services',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const services = await container.catalogService.listServices(req.tenant!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        workType: typeof req.query.workType === 'string' ? req.query.workType : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        activeOnly: req.query.activeOnly !== 'false',
        ...readPageQuery(req.query),
      });
      return ok(res, services);
    }),
  );

  router.post(
    '/services/recipe-quantities',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const quantities = await container.suggestServiceRecipe.suggest(req.tenant!, req.body);
      return ok(res, quantities);
    }),
  );

  router.get(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.getService(
        req.tenant!,
        paramId(req, 'serviceId'),
      );
      return ok(res, service);
    }),
  );

  router.post(
    '/services',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.createService(req.tenant!, req.body);
      return created(res, service);
    }),
  );

  router.patch(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const service = await container.catalogService.updateService(
        req.tenant!,
        paramId(req, 'serviceId'),
        req.body,
      );
      return ok(res, service);
    }),
  );

  router.delete(
    '/services/:serviceId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.catalogService.archiveService(
        req.tenant!,
        paramId(req, 'serviceId'),
      );
      return ok(res, result);
    }),
  );

  router.get(
    '/materials',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const materials = await container.catalogService.listMaterials(req.tenant!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        activeOnly: req.query.activeOnly !== 'false',
        ...readPageQuery(req.query),
      });
      return ok(res, materials);
    }),
  );

  router.post(
    '/materials',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const material = await container.catalogService.createMaterial(req.tenant!, req.body);
      return created(res, material);
    }),
  );

  router.patch(
    '/materials/:materialId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const material = await container.catalogService.updateMaterial(
        req.tenant!,
        paramId(req, 'materialId'),
        req.body,
      );
      return ok(res, material);
    }),
  );

  router.delete(
    '/materials/:materialId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.catalogService.archiveMaterial(
        req.tenant!,
        paramId(req, 'materialId'),
      );
      return ok(res, result);
    }),
  );

  router.get(
    '/vendors',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const vendors = await container.catalogService.listVendors(req.tenant!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        activeOnly: req.query.activeOnly !== 'false',
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
        ...readPageQuery(req.query),
      });
      return ok(res, vendors);
    }),
  );

  router.post(
    '/vendors',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const vendor = await container.catalogService.createVendor(req.tenant!, req.body);
      return created(res, vendor);
    }),
  );

  router.get(
    '/vendors/:vendorId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const vendor = await container.catalogService.getVendor(req.tenant!, paramId(req, 'vendorId'));
      return ok(res, vendor);
    }),
  );

  router.patch(
    '/vendors/:vendorId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const vendor = await container.catalogService.updateVendor(
        req.tenant!,
        paramId(req, 'vendorId'),
        req.body,
      );
      return ok(res, vendor);
    }),
  );

  router.delete(
    '/vendors/:vendorId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.catalogService.archiveVendor(
        req.tenant!,
        paramId(req, 'vendorId'),
      );
      return ok(res, result);
    }),
  );

  router.get(
    '/partners',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const partners = await container.catalogService.listPartners(req.tenant!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
        specialty: typeof req.query.specialty === 'string' ? req.query.specialty : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        locationId: typeof req.query.locationId === 'string' ? req.query.locationId : undefined,
        activeOnly: req.query.activeOnly !== 'false',
        ...readPageQuery(req.query),
      });
      return ok(res, partners);
    }),
  );

  router.post(
    '/partners',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const partner = await container.catalogService.createPartner(req.tenant!, req.body);
      return created(res, partner);
    }),
  );

  router.get(
    '/partners/:partnerId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const partner = await container.catalogService.getPartner(
        req.tenant!,
        paramId(req, 'partnerId'),
      );
      return ok(res, partner);
    }),
  );

  router.patch(
    '/partners/:partnerId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const partner = await container.catalogService.updatePartner(
        req.tenant!,
        paramId(req, 'partnerId'),
        req.body,
      );
      return ok(res, partner);
    }),
  );

  router.delete(
    '/partners/:partnerId',
    asyncHandler(async (req: AuthenticatedRequest, res) => {
      const result = await container.catalogService.archivePartner(
        req.tenant!,
        paramId(req, 'partnerId'),
      );
      return ok(res, result);
    }),
  );

  return router;
}
