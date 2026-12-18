import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { createSqsClient, requireEnv } from '@fileflow/shared';

const sqs = createSqsClient();

async function showQueue(label: string, queueUrl: string) {
  const { Attributes = {} } = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: queueUrl,
      AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'],
    }),
  );
  const waiting = Attributes.ApproximateNumberOfMessages;
  const inProgress = Attributes.ApproximateNumberOfMessagesNotVisible;
  console.log(`${label.padEnd(18)} waiting: ${waiting}  in progress: ${inProgress}`);
}

await showQueue('Job queue', requireEnv('JOB_QUEUE_URL'));
await showQueue('Dead-letter queue', requireEnv('DEAD_LETTER_QUEUE_URL'));
