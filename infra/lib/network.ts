import {
  GatewayVpcEndpointAwsService,
  InterfaceVpcEndpointAwsService,
  Peer,
  Port,
  PrefixList,
  SecurityGroup,
  SubnetType,
  Vpc,
} from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';

export interface NetworkProps {
  isLocal: boolean;
}

/**
 * Only the load balancer is public. The containers have no internet access at all:
 * they reach AWS services through VPC endpoints.
 */
export class Network extends Construct {
  readonly vpc: Vpc;
  readonly loadBalancerSecurityGroup: SecurityGroup;
  readonly apiSecurityGroup: SecurityGroup;
  readonly workerSecurityGroup: SecurityGroup;

  constructor(scope: Construct, id: string, { isLocal }: NetworkProps) {
    super(scope, id);

    this.vpc = new Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: SubnetType.PUBLIC, cidrMask: 24 },
        { name: 'private', subnetType: SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    this.loadBalancerSecurityGroup = new SecurityGroup(this, 'LoadBalancerSecurityGroup', {
      vpc: this.vpc,
      description: 'Load balancer: accepts CloudFront only',
      allowAllOutbound: false,
    });
    // CDK adds "accept the load balancer" when api-service.ts registers the API as a target.
    this.apiSecurityGroup = new SecurityGroup(this, 'ApiSecurityGroup', {
      vpc: this.vpc,
      description: 'API: accepts the load balancer only',
    });
    this.workerSecurityGroup = new SecurityGroup(this, 'WorkerSecurityGroup', {
      vpc: this.vpc,
      description: 'Worker: accepts nothing',
    });

    if (isLocal) {
      // The emulator has no CloudFront address list, and its load balancer is reached from the laptop.
      this.loadBalancerSecurityGroup.addIngressRule(Peer.anyIpv4(), Port.tcp(80), 'Local emulator');
    } else {
      this.allowCloudFront();
    }
    this.addEndpoints();
  }

  private allowCloudFront() {
    const cloudFront = PrefixList.fromLookup(this, 'CloudFrontAddresses', {
      prefixListName: 'com.amazonaws.global.cloudfront.origin-facing',
    });
    this.loadBalancerSecurityGroup.addIngressRule(
      Peer.prefixList(cloudFront.prefixListId),
      Port.tcp(80),
      'CloudFront',
    );
  }

  private addEndpoints() {
    // Gateway endpoints are free. ECR also stores its image layers in S3.
    this.vpc.addGatewayEndpoint('S3Endpoint', { service: GatewayVpcEndpointAwsService.S3 });
    this.vpc.addGatewayEndpoint('DynamoDbEndpoint', {
      service: GatewayVpcEndpointAwsService.DYNAMODB,
    });

    const securityGroup = new SecurityGroup(this, 'EndpointSecurityGroup', {
      vpc: this.vpc,
      description: 'VPC endpoints: accept the API and the worker',
      allowAllOutbound: false,
    });
    securityGroup.addIngressRule(this.apiSecurityGroup, Port.tcp(443), 'API');
    securityGroup.addIngressRule(this.workerSecurityGroup, Port.tcp(443), 'Worker');

    // Interface endpoints cost money for every hour they exist.
    const interfaceEndpoints = {
      EcrApi: InterfaceVpcEndpointAwsService.ECR,
      EcrDocker: InterfaceVpcEndpointAwsService.ECR_DOCKER,
      Logs: InterfaceVpcEndpointAwsService.CLOUDWATCH_LOGS,
      Sqs: InterfaceVpcEndpointAwsService.SQS,
      SecretsManager: InterfaceVpcEndpointAwsService.SECRETS_MANAGER,
    };
    for (const [name, service] of Object.entries(interfaceEndpoints)) {
      this.vpc.addInterfaceEndpoint(`${name}Endpoint`, {
        service,
        subnets: { subnetType: SubnetType.PRIVATE_ISOLATED },
        securityGroups: [securityGroup],
        open: false,
      });
    }
  }
}
