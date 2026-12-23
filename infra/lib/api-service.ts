import { Duration } from 'aws-cdk-lib';
import { SubnetType } from 'aws-cdk-lib/aws-ec2';
import type { IRepository } from 'aws-cdk-lib/aws-ecr';
import { Secret as ContainerSecret, type Cluster } from 'aws-cdk-lib/aws-ecs';
import {
  ApplicationLoadBalancer,
  ApplicationProtocol,
} from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import type { ISecret } from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { ContainerService } from './container-service.js';
import { LOCAL } from './local.js';
import type { Network } from './network.js';
import { allowObjects } from './permissions.js';
import type { Storage } from './storage.js';

const API_PORT = 3000;

export interface ApiServiceProps {
  network: Network;
  cluster: Cluster;
  storage: Storage;
  repository: IRepository;
  imageTag: string;
  originSecret: ISecret;
  isLocal: boolean;
}

export class ApiService extends Construct {
  readonly loadBalancer: ApplicationLoadBalancer;

  constructor(scope: Construct, id: string, props: ApiServiceProps) {
    super(scope, id);
    const { network, storage } = props;

    const api = new ContainerService(this, 'Container', {
      network,
      cluster: props.cluster,
      securityGroup: network.apiSecurityGroup,
      repository: props.repository,
      imageTag: props.imageTag,
      isLocal: props.isLocal,
      port: API_PORT,
      environment: {
        // Upload and download links are opened by the browser, outside Docker
        ...(props.isLocal ? { AWS_ENDPOINT_URL_S3: LOCAL.endpointFromBrowser } : {}),
        PORT: String(API_PORT),
        UPLOADS_BUCKET: storage.uploadsBucket.bucketName,
        OUTPUTS_BUCKET: storage.outputsBucket.bucketName,
        JOB_QUEUE_URL: storage.jobQueue.queueUrl,
        JOBS_TABLE: storage.jobsTable.tableName,
      },
      secrets: { ORIGIN_SECRET: ContainerSecret.fromSecretsManager(props.originSecret) },
    });

    // An upload or download link can only do what the role that signed it may do.
    allowObjects(api.taskRole, 's3:PutObject', storage.uploadsBucket, 'uploads');
    allowObjects(api.taskRole, 's3:GetObject', storage.outputsBucket, 'outputs');
    storage.jobQueue.grantSendMessages(api.taskRole);
    storage.jobsTable.grant(
      api.taskRole,
      'dynamodb:PutItem',
      'dynamodb:GetItem',
      'dynamodb:UpdateItem',
      'dynamodb:Query',
    );

    this.loadBalancer = new ApplicationLoadBalancer(this, 'LoadBalancer', {
      vpc: network.vpc,
      internetFacing: true,
      vpcSubnets: { subnetType: SubnetType.PUBLIC },
      securityGroup: network.loadBalancerSecurityGroup,
    });
    const listener = this.loadBalancer.addListener('Http', { port: 80, open: false });
    listener.addTargets('Api', {
      port: API_PORT,
      protocol: ApplicationProtocol.HTTP,
      targets: [api.service],
      healthCheck: { path: '/health' },
      deregistrationDelay: Duration.seconds(15),
    });
  }
}
