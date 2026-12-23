// Confirms that the deployed resources exist in the local emulator with the right settings.
import { readFileSync } from 'node:fs';
import { DescribeTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  GetBucketCorsCommand,
  GetBucketLifecycleConfigurationCommand,
  GetBucketNotificationConfigurationCommand,
  HeadBucketCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';

// Always the emulator: this script must never touch a real AWS account.
const config = {
  endpoint: 'http://localhost:4566',
  region: 'us-east-1',
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
};
const s3 = new S3Client({ ...config, forcePathStyle: true });
const sqs = new SQSClient(config);
const dynamodb = new DynamoDBClient(config);

const outputsFile = new URL('../local/outputs.json', import.meta.url);
const outputs = JSON.parse(readFileSync(outputsFile, 'utf8')).FileFlowApp as Record<string, string>;

function output(name: string): string {
  const value = outputs[name];
  if (!value) throw new Error(`Missing stack output: ${name}`);
  return value;
}

let failed = false;

async function check(label: string, test: () => Promise<boolean>) {
  let ok = false;
  let reason = '';
  try {
    ok = await test();
  } catch (error) {
    reason = ` (${error instanceof Error ? error.message : String(error)})`;
  }
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${reason}`);
}

const uploads = { Bucket: output('UploadsBucketName') };

await check('Uploads bucket exists', async () => {
  await s3.send(new HeadBucketCommand(uploads));
  return true;
});
await check('Uploads bucket allows browser PUT (CORS)', async () => {
  const { CORSRules } = await s3.send(new GetBucketCorsCommand(uploads));
  return CORSRules?.[0]?.AllowedMethods?.includes('PUT') ?? false;
});
await check('Uploads bucket expires files after 7 days', async () => {
  const { Rules } = await s3.send(new GetBucketLifecycleConfigurationCommand(uploads));
  return Rules?.[0]?.Expiration?.Days === 7;
});
await check('Uploads bucket sends events to EventBridge', async () => {
  const result = await s3.send(new GetBucketNotificationConfigurationCommand(uploads));
  return result.EventBridgeConfiguration !== undefined;
});
await check('Outputs bucket exists', async () => {
  await s3.send(new HeadBucketCommand({ Bucket: output('OutputsBucketName') }));
  return true;
});
await check('Dead-letter queue exists', async () => {
  await sqs.send(new GetQueueAttributesCommand({ QueueUrl: output('DeadLetterQueueUrl') }));
  return true;
});
await check('Job queue moves messages to the DLQ after 3 receives', async () => {
  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: output('JobQueueUrl'),
      AttributeNames: ['RedrivePolicy'],
    }),
  );
  return Number(JSON.parse(Attributes?.RedrivePolicy ?? '{}').maxReceiveCount) === 3;
});
await check('Jobs table has the recent-jobs index', async () => {
  const { Table } = await dynamodb.send(
    new DescribeTableCommand({ TableName: output('JobsTableName') }),
  );
  return Table?.GlobalSecondaryIndexes?.some((i) => i.IndexName === 'recent-jobs') ?? false;
});

process.exitCode = failed ? 1 : 0;
