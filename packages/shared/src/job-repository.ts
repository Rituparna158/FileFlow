import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import type { Job, JobStatus } from './job.js';

const RECENT_JOBS_INDEX = 'recent-jobs';
const RECENT_JOBS_PARTITION = 'JOBS';

// A status may only be entered from one of these, so it can never jump backwards.
// `processing` can follow itself because SQS may deliver the same message again.
const allowedPreviousStatuses: Record<JobStatus, JobStatus[]> = {
  pending: ['failed'],
  processing: ['pending', 'processing'],
  completed: ['processing'],
  failed: ['pending', 'processing'],
};

export interface JobResult {
  outputKey?: string;
  error?: string;
  rejected?: boolean;
}

export class JobRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async create(job: Job): Promise<void> {
    await this.client.send(
      new PutCommand({
        TableName: this.tableName,
        Item: { ...this.key(job.jobId), gsi1pk: RECENT_JOBS_PARTITION, ...job },
        ConditionExpression: 'attribute_not_exists(pk)',
      }),
    );
  }

  async findById(jobId: string): Promise<Job | undefined> {
    const { Item } = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: this.key(jobId), ConsistentRead: true }),
    );
    return Item && toJob(Item);
  }

  async listRecent(limit: number): Promise<Job[]> {
    const { Items = [] } = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: RECENT_JOBS_INDEX,
        KeyConditionExpression: 'gsi1pk = :partition',
        ExpressionAttributeValues: { ':partition': RECENT_JOBS_PARTITION },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return Items.map(toJob);
  }

  /** Returns the updated job, or undefined if the current status does not allow the change. */
  async changeStatus(
    jobId: string,
    status: JobStatus,
    { outputKey, error, rejected }: JobResult = {},
  ): Promise<Job | undefined> {
    const previous = allowedPreviousStatuses[status];
    const placeholders = previous.map((_, index) => `:previous${index}`);

    try {
      const { Attributes } = await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: this.key(jobId),
          UpdateExpression:
            'SET #status = :status, updatedAt = :updatedAt, outputKey = :outputKey, #error = :error, rejected = :rejected',
          ConditionExpression: `#status IN (${placeholders.join(', ')})`,
          ExpressionAttributeNames: { '#status': 'status', '#error': 'error' },
          ExpressionAttributeValues: {
            ':status': status,
            ':updatedAt': new Date().toISOString(),
            ':outputKey': outputKey ?? null,
            ':error': error ?? null,
            ':rejected': rejected ?? null,
            ...Object.fromEntries(previous.map((value, index) => [`:previous${index}`, value])),
          },
          ReturnValues: 'ALL_NEW',
        }),
      );
      return Attributes && toJob(Attributes);
    } catch (cause) {
      if (cause instanceof ConditionalCheckFailedException) return undefined;
      throw cause;
    }
  }

  private key(jobId: string) {
    return { pk: `FILE#${jobId}` };
  }
}

function toJob(item: Record<string, unknown>): Job {
  const { pk, gsi1pk, outputKey, error, rejected, ...job } = item;
  return {
    ...job,
    ...(outputKey ? { outputKey } : {}),
    ...(error ? { error } : {}),
    ...(rejected ? { rejected } : {}),
  } as Job;
}
