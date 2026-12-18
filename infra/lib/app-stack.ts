import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import type { IRepository } from 'aws-cdk-lib/aws-ecr';
import { Cluster } from 'aws-cdk-lib/aws-ecs';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';
import { ApiService } from './api-service.js';
import { Monitoring } from './monitoring.js';
import { Network } from './network.js';
import { Storage } from './storage.js';
import { UploadValidator } from './upload-validator.js';
import { Website } from './website.js';
import { WorkerService } from './worker-service.js';

const LOCAL_WEB_ORIGIN = 'http://localhost:5173';

export interface HostingProps {
  apiRepository: IRepository;
  workerRepository: IRepository;
  imageTag: string;
  webBuildFolder: string;
  alertEmail: string;
}

export interface AppStackProps extends StackProps {
  /** Left out locally, where Docker Compose runs the API, the worker and the dashboard. */
  hosting?: HostingProps;
}

export class AppStack extends Stack {
  constructor(scope: Construct, id: string, { hosting, ...props }: AppStackProps = {}) {
    super(scope, id, props);

    const storage = new Storage(this, 'Storage', { isLocal: !hosting });
    const validator = new UploadValidator(this, 'UploadValidator', storage);

    if (hosting) {
      const website = this.addHosting(hosting, storage);
      storage.allowUploadsFrom(website.url);
      new Monitoring(this, 'Monitoring', {
        alertEmail: hosting.alertEmail,
        deadLetterQueue: storage.deadLetterQueue,
        validatorFunction: validator.function,
      });
      new CfnOutput(this, 'AppUrl', { value: website.url });
    } else {
      storage.allowUploadsFrom(LOCAL_WEB_ORIGIN);
    }

    new CfnOutput(this, 'UploadsBucketName', { value: storage.uploadsBucket.bucketName });
    new CfnOutput(this, 'OutputsBucketName', { value: storage.outputsBucket.bucketName });
    new CfnOutput(this, 'JobQueueUrl', { value: storage.jobQueue.queueUrl });
    new CfnOutput(this, 'DeadLetterQueueUrl', { value: storage.deadLetterQueue.queueUrl });
    new CfnOutput(this, 'JobsTableName', { value: storage.jobsTable.tableName });
  }

  private addHosting(hosting: HostingProps, storage: Storage): Website {
    const { imageTag } = hosting;
    const network = new Network(this, 'Network');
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
      repository: hosting.apiRepository,
    });
    new WorkerService(this, 'Worker', {
      network,
      cluster,
      storage,
      imageTag,
      repository: hosting.workerRepository,
    });

    return new Website(this, 'Website', {
      buildFolder: hosting.webBuildFolder,
      apiLoadBalancer: api.loadBalancer,
      originSecret,
    });
  }
}
