import { readFileSync, writeFileSync } from 'node:fs';

const outputsFile = new URL('../local/outputs.json', import.meta.url);
const envFile = new URL('../../.env.local', import.meta.url);
const outputs = JSON.parse(readFileSync(outputsFile, 'utf8')).FileFlowApp;

const env = {
  AWS_ENDPOINT_URL: 'http://localhost:4566',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'test',
  AWS_SECRET_ACCESS_KEY: 'test',
  UPLOADS_BUCKET: outputs.UploadsBucketName,
  OUTPUTS_BUCKET: outputs.OutputsBucketName,
  JOB_QUEUE_URL: outputs.JobQueueUrl,
  DEAD_LETTER_QUEUE_URL: outputs.DeadLetterQueueUrl,
  JOBS_TABLE: outputs.JobsTableName,
};

const lines = Object.entries(env).map(([name, value]) => `${name}=${value}`);
writeFileSync(envFile, `${lines.join('\n')}\n`);
console.log('Wrote .env.local');
