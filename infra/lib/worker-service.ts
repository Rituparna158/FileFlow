import type { IRepository } from 'aws-cdk-lib/aws-ecr';
import type { Cluster } from 'aws-cdk-lib/aws-ecs';
import { Construct } from 'constructs';
import { ContainerService } from './container-service.js';
import type { Network } from './network.js';
import { allowObjects } from './permissions.js';
import type { Storage } from './storage.js';

export interface WorkerServiceProps {
  network: Network;
  cluster: Cluster;
  storage: Storage;
  repository: IRepository;
  imageTag: string;
  isLocal: boolean;
}

export class WorkerService extends Construct {
  constructor(scope: Construct, id: string, props: WorkerServiceProps) {
    super(scope, id);
    const { network, storage } = props;

    const worker = new ContainerService(this, 'Container', {
      network,
      cluster: props.cluster,
      securityGroup: network.workerSecurityGroup,
      repository: props.repository,
      imageTag: props.imageTag,
      isLocal: props.isLocal,
      environment: {
        UPLOADS_BUCKET: storage.uploadsBucket.bucketName,
        OUTPUTS_BUCKET: storage.outputsBucket.bucketName,
        JOB_QUEUE_URL: storage.jobQueue.queueUrl,
        JOBS_TABLE: storage.jobsTable.tableName,
      },
    });

    allowObjects(worker.taskRole, 's3:GetObject', storage.uploadsBucket, 'uploads');
    allowObjects(worker.taskRole, 's3:PutObject', storage.outputsBucket, 'outputs');
    storage.jobQueue.grantConsumeMessages(worker.taskRole);
    storage.jobsTable.grant(worker.taskRole, 'dynamodb:UpdateItem');
  }
}
