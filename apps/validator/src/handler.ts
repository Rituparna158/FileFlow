import {
  createDynamoDbClient,
  createLogger,
  createS3Client,
  createSqsClient,
  JobQueue,
  JobRepository,
  requireEnv,
} from '@fileflow/shared';
import type { S3ObjectCreatedNotificationEvent } from 'aws-lambda';
import { UploadReader } from './upload-reader.js';
import { UploadValidator } from './upload-validator.js';

const validator = new UploadValidator(
  new JobRepository(createDynamoDbClient(), requireEnv('JOBS_TABLE')),
  new UploadReader(createS3Client(), requireEnv('UPLOADS_BUCKET')),
  new JobQueue(createSqsClient(), requireEnv('JOB_QUEUE_URL')),
  createLogger('validator'),
);

export async function handler(event: S3ObjectCreatedNotificationEvent): Promise<void> {
  const { key, size } = event.detail.object;
  await validator.validate(key, size);
}
