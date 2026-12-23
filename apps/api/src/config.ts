import { requireEnv } from '@fileflow/shared';

export function loadConfig() {
  return {
    port: Number(process.env.PORT ?? 3000),
    uploadsBucket: requireEnv('UPLOADS_BUCKET'),
    outputsBucket: requireEnv('OUTPUTS_BUCKET'),
    jobQueueUrl: requireEnv('JOB_QUEUE_URL'),
    jobsTable: requireEnv('JOBS_TABLE'),
    // Only set on AWS, from Secrets Manager
    originSecret: process.env.ORIGIN_SECRET,
  };
}
