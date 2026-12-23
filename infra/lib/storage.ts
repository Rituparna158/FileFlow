import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, Billing, TableV2 } from 'aws-cdk-lib/aws-dynamodb';
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
  HttpMethods,
  type BucketProps,
  type CfnBucket,
} from 'aws-cdk-lib/aws-s3';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { MAX_RECEIVE_COUNT } from '@fileflow/shared/job';
import { Construct } from 'constructs';

export interface StorageProps {
  isLocal: boolean;
}

/** Where files, waiting jobs and job statuses are kept. */
export class Storage extends Construct {
  readonly uploadsBucket: Bucket;
  readonly outputsBucket: Bucket;
  readonly jobQueue: Queue;
  readonly deadLetterQueue: Queue;
  readonly jobsTable: TableV2;

  constructor(scope: Construct, id: string, { isLocal }: StorageProps) {
    super(scope, id);

    const bucketDefaults: BucketProps = {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // Learning project: delete files after 7 days, and everything on `cdk destroy`
      lifecycleRules: [{ expiration: Duration.days(7) }],
      removalPolicy: RemovalPolicy.DESTROY,
      // Uses a helper Lambda that does not work on Floci (see docs/compatibility.md)
      autoDeleteObjects: !isLocal,
    };

    this.uploadsBucket = new Bucket(this, 'UploadsBucket', bucketDefaults);
    this.outputsBucket = new Bucket(this, 'OutputsBucket', bucketDefaults);

    // Set directly on the CloudFormation resource: CDK's `eventBridgeEnabled` option
    // needs a helper Lambda that does not work on Floci (see docs/compatibility.md).
    const cfnUploadsBucket = this.uploadsBucket.node.defaultChild as CfnBucket;
    cfnUploadsBucket.notificationConfiguration = {
      eventBridgeConfiguration: { eventBridgeEnabled: true },
    };

    this.deadLetterQueue = new Queue(this, 'DeadLetterQueue', {
      enforceSSL: true,
      // Longest allowed, so there is time to investigate failures
      retentionPeriod: Duration.days(14),
    });

    this.jobQueue = new Queue(this, 'JobQueue', {
      enforceSSL: true,
      // Must be longer than the slowest job, or a second worker picks it up too
      visibilityTimeout: Duration.minutes(2),
      // Long polling: wait for messages instead of asking repeatedly
      receiveMessageWaitTime: Duration.seconds(20),
      deadLetterQueue: { queue: this.deadLetterQueue, maxReceiveCount: MAX_RECEIVE_COUNT },
    });

    this.jobsTable = new TableV2(this, 'JobsTable', {
      // pk = FILE#<jobId>
      partitionKey: { name: 'pk', type: AttributeType.STRING },
      billing: Billing.onDemand(),
      removalPolicy: RemovalPolicy.DESTROY,
      globalSecondaryIndexes: [
        {
          // "Show recent jobs": every job has gsi1pk = JOBS, sorted by createdAt
          indexName: 'recent-jobs',
          partitionKey: { name: 'gsi1pk', type: AttributeType.STRING },
          sortKey: { name: 'createdAt', type: AttributeType.STRING },
        },
      ],
    });
  }

  /** The browser uploads straight to S3, so S3 must accept requests from our web page. */
  allowUploadsFrom(webOrigin: string) {
    this.uploadsBucket.addCorsRule({
      allowedOrigins: [webOrigin],
      allowedMethods: [HttpMethods.PUT],
      allowedHeaders: ['content-type'],
      maxAge: 3000,
    });
  }
}
