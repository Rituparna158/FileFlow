import { Duration, Stack } from 'aws-cdk-lib';
import { SubnetType, type SecurityGroup } from 'aws-cdk-lib/aws-ec2';
import type { IRepository } from 'aws-cdk-lib/aws-ecr';
import {
  ContainerImage,
  FargateService,
  FargateTaskDefinition,
  LogDrivers,
  type Cluster,
  type Secret,
} from 'aws-cdk-lib/aws-ecs';
import type { IRole } from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import { LOCAL } from './local.js';
import { createLogGroup } from './logs.js';
import type { Network } from './network.js';

export interface ContainerServiceProps {
  network: Network;
  cluster: Cluster;
  securityGroup: SecurityGroup;
  repository: IRepository;
  imageTag: string;
  environment: Record<string, string>;
  secrets?: Record<string, Secret>;
  port?: number;
  isLocal: boolean;
}

/** One container on Fargate, in the private subnets, with its own role and logs. */
export class ContainerService extends Construct {
  readonly service: FargateService;
  readonly taskRole: IRole;

  constructor(scope: Construct, id: string, props: ContainerServiceProps) {
    super(scope, id);

    const task = new FargateTaskDefinition(this, 'Task', { cpu: 256, memoryLimitMiB: 512 });
    task.addContainer('Container', {
      image: props.isLocal
        ? this.localImage(props.repository, props.imageTag)
        : ContainerImage.fromEcrRepository(props.repository, props.imageTag),
      environment: {
        ...(props.isLocal
          ? { AWS_ENDPOINT_URL: LOCAL.endpointFromContainers, AWS_REGION: Stack.of(this).region }
          : {}),
        ...props.environment,
      },
      secrets: props.secrets,
      portMappings: props.port ? [{ containerPort: props.port }] : undefined,
      logging: LogDrivers.awsLogs({ logGroup: createLogGroup(this), streamPrefix: 'task' }),
      // Time for the worker to finish its current job
      stopTimeout: Duration.seconds(30),
    });
    this.taskRole = task.taskRole;
    if (props.isLocal) props.repository.grantPull(task.obtainExecutionRole());

    this.service = new FargateService(this, 'Service', {
      cluster: props.cluster,
      taskDefinition: task,
      desiredCount: 1,
      minHealthyPercent: 100,
      vpcSubnets: { subnetType: SubnetType.PRIVATE_ISOLATED },
      assignPublicIp: false,
      securityGroups: [props.securityGroup],
      // Undo a deployment whose containers keep failing
      circuitBreaker: { rollback: true },
    });
    // Without the VPC endpoints and their rules, the container could not download its image.
    this.service.node.addDependency(props.network);
  }

  /** The address the image was pushed to, since Docker cannot resolve the emulator's ECR hostname */
  private localImage(repository: IRepository, tag: string): ContainerImage {
    const { account, region } = Stack.of(this);
    return ContainerImage.fromRegistry(
      `${LOCAL.registry}/${account}/${region}/${repository.repositoryName}:${tag}`,
    );
  }
}
