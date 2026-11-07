import { ConsoleNotificationAdapter } from './infrastructure/notifications/NotificationPort.js';
import { LocalStorageAdapter } from './infrastructure/storage/StoragePort.js';
import { AuditService } from './modules/audit/application/AuditService.js';
import { PermissionResolver } from './modules/access/application/PermissionResolver.js';
import { AccessService } from './modules/access/application/AccessService.js';
import { OrganizationBootstrapService } from './modules/organization/application/OrganizationBootstrapService.js';
import { OrganizationService } from './modules/organization/application/OrganizationService.js';
import { AuthService } from './modules/identity/application/AuthService.js';
import { ClientService } from './modules/clients/application/ClientService.js';
import { CatalogService } from './modules/catalog/application/CatalogService.js';
import { QuoteService } from './modules/quotes/application/QuoteService.js';
import { QuotePdfService } from './modules/quotes/application/QuotePdfService.js';
import { ContractService } from './modules/contracts/application/ContractService.js';
import { ProjectService } from './modules/projects/application/ProjectService.js';

const notifications = new ConsoleNotificationAdapter();
const storage = new LocalStorageAdapter();
const auditService = new AuditService();
const permissionResolver = new PermissionResolver();
const bootstrapService = new OrganizationBootstrapService();
const authService = new AuthService(
  bootstrapService,
  permissionResolver,
  auditService,
  notifications,
);
const accessService = new AccessService(permissionResolver, auditService, notifications);
const organizationService = new OrganizationService(permissionResolver, auditService);
const clientService = new ClientService(permissionResolver, auditService);
const catalogService = new CatalogService(permissionResolver, auditService);
const quoteService = new QuoteService(permissionResolver, auditService);
const quotePdfService = new QuotePdfService(quoteService);
const contractService = new ContractService(permissionResolver, auditService, accessService);
const projectService = new ProjectService(permissionResolver, auditService);

accessService.setDecisionHandler(async (organizationId, resourceType, resourceId, decision, actorUserId) => {
  if (resourceType !== 'contract_change_order') return null;
  return contractService.applyChangeOrderDecision(
    organizationId,
    resourceId,
    decision,
    actorUserId,
  );
});

export const container = {
  notifications,
  storage,
  auditService,
  permissionResolver,
  authService,
  accessService,
  organizationService,
  clientService,
  catalogService,
  quoteService,
  quotePdfService,
  contractService,
  projectService,
};

export type AppContainer = typeof container;
