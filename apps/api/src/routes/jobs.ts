import type { Logger } from '@fileflow/shared';
import { Router } from 'express';
import type { JobService } from '../services/job-service.js';
import { createJobSchema, jobIdSchema } from './job-schemas.js';

export function createJobRouter(jobService: JobService, logger: Logger) {
  const router = Router();

  router.param('jobId', (_req, res, next, value) => {
    res.locals.jobId = jobIdSchema.parse(value);
    next();
  });

  router.post('/', async (req, res) => {
    const { fileName, contentType } = createJobSchema.parse(req.body);
    const result = await jobService.createJob(fileName, contentType);
    logger.info({ jobId: result.job.jobId }, 'Job created');
    res.status(201).json(result);
  });

  router.get('/', async (_req, res) => {
    res.json({ jobs: await jobService.listJobs() });
  });

  router.get('/:jobId', async (req, res) => {
    res.json(await jobService.getJob(req.params.jobId));
  });

  router.get('/:jobId/download', async (req, res) => {
    const { jobId } = req.params;
    const downloadUrl = await jobService.getDownloadUrl(jobId);
    logger.info({ jobId }, 'Download link created');
    res.json({ downloadUrl });
  });

  router.post('/:jobId/retry', async (req, res) => {
    const { jobId } = req.params;
    const job = await jobService.retryJob(jobId);
    logger.info({ jobId }, 'Job queued for retry');
    res.json(job);
  });

  return router;
}
