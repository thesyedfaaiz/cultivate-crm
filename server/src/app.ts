import express from 'express';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { container } from './container.js';
import { createAuthRoutes } from './modules/identity/interface/authRoutes.js';
import { createOrganizationRoutes } from './modules/organization/interface/organizationRoutes.js';
import { createAccessRoutes } from './modules/access/interface/accessRoutes.js';
import { createClientRoutes } from './modules/clients/interface/clientRoutes.js';
import { createCatalogRoutes } from './modules/catalog/interface/catalogRoutes.js';
import { createQuoteRoutes } from './modules/quotes/interface/quoteRoutes.js';
import { createContractRoutes } from './modules/contracts/interface/contractRoutes.js';
import { createPaymentRoutes } from './modules/payments/interface/paymentRoutes.js';
import { createProjectRoutes } from './modules/projects/interface/projectRoutes.js';
import { createDrawingRoutes } from './modules/drawings/interface/drawingRoutes.js';
import { createFileRoutes } from './modules/files/interface/fileRoutes.js';
import { createPublicFileRoutes } from './modules/files/interface/publicFileRoutes.js';
import { createCommunicationRoutes } from './modules/communications/interface/communicationRoutes.js';
import { createReportRoutes } from './modules/reports/interface/reportRoutes.js';
import { errorHandler, notFoundHandler } from './shared/http/errorHandler.js';
import { createPortalRoutes } from './modules/portal/interface/portalRoutes.js';
import { createAuthMiddleware, requireTenant, requireStaff } from './shared/http/authMiddleware.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'cultivate-crm-api',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/auth', createAuthRoutes(container));
  app.use('/api/portal', createPortalRoutes(container));
  app.use('/api/public', createPublicFileRoutes(container));
  app.use('/api', createAuthMiddleware(container.permissionResolver), requireTenant, requireStaff);
  app.use('/api/organization', createOrganizationRoutes(container));
  app.use('/api/access', createAccessRoutes(container));
  app.use('/api/clients', createClientRoutes(container));
  app.use('/api/catalog', createCatalogRoutes(container));
  app.use('/api/quotes', createQuoteRoutes(container));
  app.use('/api/contracts', createContractRoutes(container));
  app.use('/api/projects', createProjectRoutes(container));
  app.use('/api/drawings', createDrawingRoutes(container));
  app.use('/api/payments', createPaymentRoutes(container));
  app.use('/api/files', createFileRoutes(container));
  app.use('/api/communications', createCommunicationRoutes(container));
  app.use('/api/reports', createReportRoutes(container));

  app.use(
    '/uploads',
    (req, res, next) => {
      if (!/^\/[a-f0-9]{24}\/brand\/[^/]+$/.test(req.path)) return res.sendStatus(404);
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(path.join(process.cwd(), 'uploads'), {
      index: false,
      dotfiles: 'deny',
      maxAge: '1h',
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
