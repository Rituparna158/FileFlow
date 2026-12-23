import {
  createDynamoDbClient,
  createLogger,
  createS3Client,
  createSqsClient,
  JobQueue,
  JobRepository,
} from '@fileflow/shared';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { FileStorage } from './services/file-storage.js';
import { JobService } from './services/job-service.js';

const config = loadConfig();
const logger = createLogger('api');

const jobService = new JobService(
  new JobRepository(createDynamoDbClient(), config.jobsTable),
  new FileStorage(createS3Client(), config.uploadsBucket, config.outputsBucket),
  new JobQueue(createSqsClient(), config.jobQueueUrl),
);

const server = buildApp(jobService, logger, config.originSecret).listen(config.port, (error) => {
  if (error) {
    logger.error({ err: error }, 'API could not start');
    process.exit(1);
  }
  logger.info({ port: config.port }, 'API started');
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close());
}
