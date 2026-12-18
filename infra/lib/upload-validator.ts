import { fileURLToPath } from 'node:url';
import { Duration } from 'aws-cdk-lib';
import { Rule } from 'aws-cdk-lib/aws-events';
import { LambdaFunction } from 'aws-cdk-lib/aws-events-targets';
import { Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import { createLogGroup } from './logs.js';
import { allowObjects } from './permissions.js';
import type { Storage } from './storage.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

/** Lambda that checks every new upload before it may enter the job queue. */
export class UploadValidator extends Construct {
  readonly function: NodejsFunction;

  constructor(scope: Construct, id: string, { uploadsBucket, jobQueue, jobsTable }: Storage) {
    super(scope, id);

    const logGroup = createLogGroup(this);
    // The role CDK creates by default may write to every log group in the account.
    const role = new Role(this, 'Role', {
      assumedBy: new ServicePrincipal('lambda.amazonaws.com'),
    });
    logGroup.grantWrite(role);
    allowObjects(role, 's3:GetObject', uploadsBucket, 'uploads');
    jobQueue.grantSendMessages(role);
    jobsTable.grant(role, 'dynamodb:GetItem', 'dynamodb:UpdateItem');

    this.function = new NodejsFunction(this, 'Function', {
      runtime: Runtime.NODEJS_22_X,
      projectRoot,
      depsLockFilePath: `${projectRoot}package-lock.json`,
      entry: `${projectRoot}apps/validator/src/handler.ts`,
      memorySize: 256,
      timeout: Duration.seconds(15),
      role,
      logGroup,
      environment: {
        UPLOADS_BUCKET: uploadsBucket.bucketName,
        JOB_QUEUE_URL: jobQueue.queueUrl,
        JOBS_TABLE: jobsTable.tableName,
      },
    });

    new Rule(this, 'UploadCreated', {
      eventPattern: {
        source: ['aws.s3'],
        detailType: ['Object Created'],
        detail: {
          bucket: { name: [uploadsBucket.bucketName] },
          object: { key: [{ prefix: 'uploads/' }] },
        },
      },
      targets: [new LambdaFunction(this.function)],
    });
  }
}
