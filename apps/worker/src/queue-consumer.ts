import { setTimeout as sleep } from 'node:timers/promises';
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  type Message,
  type SQSClient,
} from '@aws-sdk/client-sqs';
import type { JobMessage, Logger } from '@fileflow/shared';
import type { JobProcessor } from './job-processor.js';

const LONG_POLL_SECONDS = 10;
const RETRY_DELAY_SECONDS = 5;

export class QueueConsumer {
  private isStopping = false;

  constructor(
    private readonly client: SQSClient,
    private readonly queueUrl: string,
    private readonly processor: JobProcessor,
    private readonly logger: Logger,
  ) {}

  /**
   * Lets the current request and job finish, then stops. Cancelling the request instead
   * could hide a message that SQS had just handed over until its visibility timeout ends.
   */
  stop(): void {
    this.isStopping = true;
  }

  async run(): Promise<void> {
    this.logger.info('Worker started');
    while (!this.isStopping) {
      try {
        const message = await this.receive();
        if (message) await this.handle(message);
      } catch (error) {
        this.logger.error({ err: error }, 'Could not read from the queue');
        await sleep(RETRY_DELAY_SECONDS * 1000);
      }
    }
    this.logger.info('Worker stopped');
  }

  private async receive(): Promise<Message | undefined> {
    const { Messages } = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.queueUrl,
        MaxNumberOfMessages: 1,
        WaitTimeSeconds: LONG_POLL_SECONDS,
        MessageSystemAttributeNames: ['ApproximateReceiveCount'],
      }),
    );
    return Messages?.[0];
  }

  private async handle(message: Message): Promise<void> {
    const { jobId } = JSON.parse(message.Body ?? '{}') as JobMessage;
    const attempt = Number(message.Attributes?.ApproximateReceiveCount ?? 1);
    const target = { QueueUrl: this.queueUrl, ReceiptHandle: message.ReceiptHandle };

    const finished = await this.processor.process(jobId, attempt);
    if (finished) {
      await this.client.send(new DeleteMessageCommand(target));
      return;
    }
    // Leaving the message in the queue lets SQS count the failure and move it to the DLQ.
    await this.client.send(
      new ChangeMessageVisibilityCommand({ ...target, VisibilityTimeout: RETRY_DELAY_SECONDS }),
    );
  }
}
