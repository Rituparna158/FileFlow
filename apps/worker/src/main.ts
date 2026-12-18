import {
  createDynamoDbClient,
  createLogger,
  createS3Client,
  createSqsClient,
  JobRepository,
  requireEnv,
} from '@fileflow/shared';
import { FileStore } from './file-store.js';
import { JobProcessor } from './job-processor.js';
import { QueueConsumer } from './queue-consumer.js';

const logger = createLogger('worker');

const processor = new JobProcessor(
  new JobRepository(createDynamoDbClient(), requireEnv('JOBS_TABLE')),
  new FileStore(createS3Client(), requireEnv('UPLOADS_BUCKET'), requireEnv('OUTPUTS_BUCKET')),
  logger,
);
const consumer = new QueueConsumer(
  createSqsClient(),
  requireEnv('JOB_QUEUE_URL'),
  processor,
  logger,
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => consumer.stop());
}

void consumer.run();
