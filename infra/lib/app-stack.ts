import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import type { IRepository } from 'aws-cdk-lib/aws-ecr';
import { Cluster } from 'aws-cdk-lib/aws-ecs';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';
import { ApiService } from './api-service.js';
import { LOCAL } from './local.js';
import { Monitoring } from './monitoring.js';
import { Network } from './network.js';
import { Storage } from './storage.js';
import { UploadValidator } from './upload-validator.js';
import { Website } from './website.js';
import { WorkerService } from './worker-service.js';

export interface WebsiteSettings {
  /** Folder with the built React app. Locally, `npm run local:website` uploads it instead. */
  webBuildFolder?: string;
  /** Where alarms are emailed. Locally they only change state. */
  alertEmail?: string;
}

export interface HostingProps {
  apiRepository: IRepository;
  workerRepository: IRepository;
  imageTag: string;
  website: WebsiteSettings;
}

export interface AppStackProps extends StackProps {
  /** Deployed to the local emulator instead of AWS. */
  isLocal?: boolean;
  /** The API and the worker on ECS. Left out when Docker Compose runs them instead. */
  hosting?: HostingProps;
}

export class AppStack extends Stack {
  constructor(scope: Construct, id: string, { isLocal = false, hosting, ...props }: AppStackProps = {}) {
    super(scope, id, props);

    const storage = new Storage(this, 'Storage', { isLocal });
    const validator = new UploadValidator(this, 'UploadValidator', storage);
    if (hosting) this.addServices(hosting, storage, isLocal, validator);
    if (isLocal) storage.allowUploadsFrom(LOCAL.webOrigin);

    new CfnOutput(this, 'UploadsBucketName', { value: storage.uploadsBucket.bucketName });
    new CfnOutput(this, 'OutputsBucketName', { value: storage.outputsBucket.bucketName });
    new CfnOutput(this, 'JobQueueUrl', { value: storage.jobQueue.queueUrl });
    new CfnOutput(this, 'DeadLetterQueueUrl', { value: storage.deadLetterQueue.queueUrl });
    new CfnOutput(this, 'JobsTableName', { value: storage.jobsTable.tableName });
  }

  private addServices(
    hosting: HostingProps,
    storage: Storage,
    isLocal: boolean,
    validator: UploadValidator,
  ) {
    const { imageTag, website } = hosting;
    const network = new Network(this, 'Network', { isLocal });
    const cluster = new Cluster(this, 'Cluster', { vpc: network.vpc });

    // CloudFront sends this with every API call, and the API refuses calls without it.
    const originSecret = new Secret(this, 'OriginSecret', {
      generateSecretString: { passwordLength: 32, excludePunctuation: true },
    });

    const api = new ApiService(this, 'Api', {
      network,
      cluster,
      storage,
      imageTag,
      originSecret,
      isLocal,
      repository: hosting.apiRepository,
    });
    new WorkerService(this, 'Worker', {
      network,
      cluster,
      storage,
      imageTag,
      isLocal,
      repository: hosting.workerRepository,
    });

    const site = new Website(this, 'Website', {
      buildFolder: website.webBuildFolder,
      apiLoadBalancer: api.loadBalancer,
      originSecret,
      isLocal,
    });
    storage.allowUploadsFrom(isLocal ? LOCAL.cloudFrontOrigins : site.url);
    new Monitoring(this, 'Monitoring', {
      alertEmail: website.alertEmail,
      deadLetterQueue: storage.deadLetterQueue,
      validatorFunction: validator.function,
    });

    new CfnOutput(this, 'AppUrl', { value: site.url });
    if (isLocal) {
      new CfnOutput(this, 'ApiUrl', { value: LOCAL.loadBalancerUrl });
      new CfnOutput(this, 'WebsiteBucketName', { value: site.bucket.bucketName });
    }
  }
}
