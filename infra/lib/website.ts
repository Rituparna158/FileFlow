import { RemovalPolicy } from 'aws-cdk-lib';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  OriginProtocolPolicy,
  OriginRequestPolicy,
  PriceClass,
  ViewerProtocolPolicy,
  type IOrigin,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin, LoadBalancerV2Origin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import type { ApplicationLoadBalancer } from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { ISecret } from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';
import { LOCAL } from './local.js';
import { createLogGroup } from './logs.js';

export interface WebsiteProps {
  /** Folder with the built React app. Locally, `npm run local:website` uploads it instead. */
  buildFolder?: string;
  apiLoadBalancer: ApplicationLoadBalancer;
  originSecret: ISecret;
  isLocal: boolean;
}

/** CloudFront gives the dashboard and the API one address. */
export class Website extends Construct {
  readonly url: string;
  readonly bucket: Bucket;

  constructor(scope: Construct, id: string, props: WebsiteProps) {
    super(scope, id);
    const { isLocal } = props;

    this.bucket = new Bucket(this, 'Bucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      // Uses a helper Lambda that cannot report back to the local emulator
      autoDeleteObjects: !isLocal,
    });

    // The local emulator serves plain HTTP only
    const secureViewers = (policy: ViewerProtocolPolicy) =>
      isLocal ? ViewerProtocolPolicy.ALLOW_ALL : policy;

    const distribution = new Distribution(this, 'Distribution', {
      comment: 'FileFlow',
      defaultRootObject: 'index.html',
      priceClass: PriceClass.PRICE_CLASS_100,
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: secureViewers(ViewerProtocolPolicy.REDIRECT_TO_HTTPS),
      },
      additionalBehaviors: {
        '/api/*': {
          origin: this.apiOrigin(props),
          viewerProtocolPolicy: secureViewers(ViewerProtocolPolicy.HTTPS_ONLY),
          allowedMethods: AllowedMethods.ALLOW_ALL,
          cachePolicy: CachePolicy.CACHING_DISABLED,
          originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });

    this.url = isLocal
      ? `http://${distribution.distributionId}.${LOCAL.cloudFrontSuffix}`
      : `https://${distribution.distributionDomainName}`;

    if (props.buildFolder) {
      new BucketDeployment(this, 'Files', {
        sources: [Source.asset(props.buildFolder)],
        destinationBucket: this.bucket,
        distribution,
        logGroup: createLogGroup(this, 'DeploymentLogs'),
      });
    }
  }

  private apiOrigin({ apiLoadBalancer, originSecret, isLocal }: WebsiteProps): IOrigin {
    const settings = {
      // HTTPS here would need a domain name and a certificate for the load balancer
      protocolPolicy: OriginProtocolPolicy.HTTP_ONLY,
      // The template holds only a reference; CloudFormation fills in the value
      customHeaders: { 'x-origin-secret': originSecret.secretValue.unsafeUnwrap() },
    };
    // Locally the load balancer listens on the emulator's own port 80
    return isLocal
      ? new HttpOrigin(LOCAL.emulatorHost, { ...settings, httpPort: 80 })
      : new LoadBalancerV2Origin(apiLoadBalancer, settings);
  }
}
