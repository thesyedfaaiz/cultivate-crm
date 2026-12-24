import { ConsoleNotificationAdapter } from './infrastructure/notifications/NotificationPort.js';
import { SmtpNotificationAdapter } from './infrastructure/notifications/SmtpNotificationAdapter.js';
import { GhlSmsAdapter } from './infrastructure/notifications/GhlSmsAdapter.js';
import { CompositeNotificationAdapter } from './infrastructure/notifications/CompositeNotificationAdapter.js';
import { env } from './config/env.js';
import { LocalStorageAdapter } from './infrastructure/storage/StoragePort.js';
import { AuditService } from './modules/audit/application/AuditService.js';
import { PermissionResolver } from './modules/access/application/PermissionResolver.js';
import { AccessService } from './modules/access/application/AccessService.js';
import { OrganizationBootstrapService } from './modules/organization/application/OrganizationBootstrapService.js';
import { OrganizationService } from './modules/organization/application/OrganizationService.js';
import { AuthService } from './modules/identity/application/AuthService.js';
import { ClientService } from './modules/clients/application/ClientService.js';
import { ClientDocumentService } from './modules/clients/application/ClientDocumentService.js';
import { PaymentService } from './modules/payments/application/PaymentService.js';
import { VendorPaymentService } from './modules/payments/application/VendorPaymentService.js';
import { FinanceService } from './modules/payments/application/FinanceService.js';
import { CatalogService } from './modules/catalog/application/CatalogService.js';
import { SuggestServiceRecipe } from './modules/catalog/application/SuggestServiceRecipe.js';
import { OpenAiLanguageModel } from './modules/ai/infrastructure/OpenAiLanguageModel.js';
import { RecordingLanguageModel } from './modules/ai/infrastructure/RecordingLanguageModel.js';
import { UnavailableLanguageModel } from './modules/ai/infrastructure/UnavailableLanguageModel.js';
import { QuoteService } from './modules/quotes/application/QuoteService.js';
import { SuggestQuoteServices } from './modules/quotes/application/SuggestQuoteServices.js';
import { QuotePdfService } from './modules/quotes/application/QuotePdfService.js';
import { ContractService } from './modules/contracts/application/ContractService.js';
import { ProjectService } from './modules/projects/application/ProjectService.js';
import { DrawingService } from './modules/drawings/application/DrawingService.js';
import { FileService } from './modules/files/application/FileService.js';
import { CommunicationService } from './modules/communications/application/CommunicationService.js';
import { createPaymentReminderWorker } from './modules/payments/application/PaymentReminderWorker.js';
import { createWarrantyRenewalWorker } from './modules/projects/application/WarrantyRenewalWorker.js';
import { createProjectRiskAlertWorker } from './modules/projects/application/ProjectRiskAlertWorker.js';
import { createClientBirthdayWorker } from './modules/clients/application/ClientBirthdayWorker.js';
import { LocationScorecardService } from './modules/reports/application/LocationScorecardService.js';
import { PortalService } from './modules/portal/application/PortalService.js';
import { ClientPortalInviteService } from './modules/portal/application/ClientPortalInviteService.js';

const emailNotifications =
  env.SMTP_USER && env.SMTP_PASS ? new SmtpNotificationAdapter() : new ConsoleNotificationAdapter();
const smsNotifications = new GhlSmsAdapter();
const notifications =
  smsNotifications.canDeliverSms()
    ? new CompositeNotificationAdapter(emailNotifications, smsNotifications)
    : emailNotifications;
const storage = new LocalStorageAdapter();
const auditService = new AuditService();
const permissionResolver = new PermissionResolver();
const portalService = new PortalService(permissionResolver);
const clientPortalInviteService = new ClientPortalInviteService(permissionResolver, auditService, notifications);
const bootstrapService = new OrganizationBootstrapService();
const authService = new AuthService(
  bootstrapService,
  permissionResolver,
  auditService,
  notifications,
);
const accessService = new AccessService(permissionResolver, auditService, notifications);
const organizationService = new OrganizationService(permissionResolver, auditService, storage);
const clientService = new ClientService(permissionResolver, auditService);
const fileService = new FileService(permissionResolver, storage);
const clientDocumentService = new ClientDocumentService(permissionResolver, auditService, fileService);
const catalogService = new CatalogService(permissionResolver, auditService);
const languageModel = new RecordingLanguageModel(
  env.OPENAI_API_KEY ? new OpenAiLanguageModel() : new UnavailableLanguageModel(),
);
const suggestServiceRecipe = new SuggestServiceRecipe(permissionResolver, languageModel);
const suggestQuoteServices = new SuggestQuoteServices(permissionResolver, languageModel);
const communicationService = new CommunicationService(
  permissionResolver,
  auditService,
  notifications,
);
const paymentService = new PaymentService(permissionResolver, auditService, communicationService);
const vendorPaymentService = new VendorPaymentService(permissionResolver, auditService);
const financeService = new FinanceService(permissionResolver);
const locationScorecardService = new LocationScorecardService(permissionResolver);
const quoteService = new QuoteService(
  permissionResolver,
  auditService,
  notifications,
  accessService,
  communicationService,
);
const quotePdfService = new QuotePdfService(quoteService);
quoteService.attachPdf((actor, quoteId) => quotePdfService.buildClientPdf(actor, quoteId));
const contractService = new ContractService(
  permissionResolver,
  auditService,
  accessService,
  fileService,
  communicationService,
);
const projectService = new ProjectService(
  permissionResolver,
  auditService,
  fileService,
  communicationService,
);
const drawingService = new DrawingService(
  permissionResolver,
  auditService,
  fileService,
  communicationService,
);
const paymentReminderWorker = createPaymentReminderWorker(communicationService);
const warrantyRenewalWorker = createWarrantyRenewalWorker(communicationService);
const projectRiskAlertWorker = createProjectRiskAlertWorker(communicationService);
const clientBirthdayWorker = createClientBirthdayWorker(communicationService);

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
  portalService,
  clientPortalInviteService,
  authService,
  accessService,
  organizationService,
  clientService,
  clientDocumentService,
  paymentService,
  vendorPaymentService,
  financeService,
  locationScorecardService,
  catalogService,
  languageModel,
  suggestServiceRecipe,
  suggestQuoteServices,
  quoteService,
  quotePdfService,
  contractService,
  projectService,
  drawingService,
  fileService,
  communicationService,
  paymentReminderWorker,
  warrantyRenewalWorker,
  projectRiskAlertWorker,
  clientBirthdayWorker,
};

export type AppContainer = typeof container;
