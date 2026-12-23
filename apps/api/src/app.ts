import type { Logger } from '@fileflow/shared';
import express from 'express';
import { createErrorHandler } from './middleware/error-handler.js';
import { requireOriginSecret } from './middleware/require-origin-secret.js';
import { routeNotFound } from './middleware/route-not-found.js';
import { createHealthRouter } from './routes/health.js';
import { createJobRouter } from './routes/jobs.js';
import type { JobService } from './services/job-service.js';

export function buildApp(jobService: JobService, logger: Logger, originSecret?: string) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/health', createHealthRouter());
  if (originSecret) app.use(requireOriginSecret(originSecret));

  app.use(express.json());
  app.use('/api/jobs', createJobRouter(jobService, logger));

  app.use(routeNotFound);
  app.use(createErrorHandler(logger));

  return app;
}
