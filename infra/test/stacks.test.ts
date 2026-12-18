import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { AppStack } from '../lib/app-stack.js';
import { FoundationStack } from '../lib/foundation-stack.js';

// Builds the templates CDK would send to AWS. No AWS account is needed or contacted.
const env = { account: '111111111111', region: 'us-east-1' };
const alertEmail = 'alerts@example.com';
const webBuildFolder = mkdtempSync(join(tmpdir(), 'fileflow-web-'));
writeFileSync(join(webBuildFolder, 'index.html'), '');

const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
const foundationStack = new FoundationStack(app, 'Foundation', { env, alertEmail });
const appStack = new AppStack(app, 'App', {
  env,
  hosting: {
    apiRepository: foundationStack.apiRepository,
    workerRepository: foundationStack.workerRepository,
    imageTag: 'abc123',
    website: { webBuildFolder, alertEmail },
  },
});
const foundation = Template.fromStack(foundationStack);
const template = Template.fromStack(appStack);

const localApp = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
const localFoundation = new FoundationStack(localApp, 'LocalFoundation');
const local = Template.fromStack(
  new AppStack(localApp, 'LocalApp', {
    isLocal: true,
    hosting: {
      apiRepository: localFoundation.apiRepository,
      workerRepository: localFoundation.workerRepository,
      imageTag: 'abc123',
      website: {},
    },
  }),
);

function containerEnvironment(stack: Template): string[] {
  const definitions = Object.values(stack.findResources('AWS::ECS::TaskDefinition'));
  return definitions.flatMap((definition) =>
    definition.Properties.ContainerDefinitions[0].Environment.map(
      ({ Name }: { Name: string }) => Name,
    ),
  );
}

interface Statement {
  Effect: string;
  Action: string | string[];
  Resource: unknown;
}

function findStatements(): { policy: string; statement: Statement }[] {
  return Object.entries(template.findResources('AWS::IAM::Policy')).flatMap(([policy, resource]) =>
    resource.Properties.PolicyDocument.Statement.map((statement: Statement) => ({
      policy,
      statement,
    })),
  );
}

// CDK creates this helper to copy the React build to S3. Its permissions are not ours to choose.
const isCdkHelper = (policy: string) => policy.startsWith('CustomCDKBucketDeployment');

test('our roles have no wildcard actions or resources', () => {
  for (const { policy, statement } of findStatements()) {
    if (isCdkHelper(policy)) continue;
    const actions = [statement.Action].flat();
    assert.deepEqual(actions.filter((action) => action.includes('*')), [], policy);
    // AWS does not support a specific resource for this one action.
    if (actions.join() === 'ecr:GetAuthorizationToken') continue;
    assert.equal([statement.Resource].flat().includes('*'), false, `${policy}: ${actions}`);
  }
});

test('the validator does not use the broad AWS managed policy', () => {
  template.hasResourceProperties('AWS::IAM::Role', {
    AssumeRolePolicyDocument: {
      Statement: [Match.objectLike({ Principal: { Service: 'lambda.amazonaws.com' } })],
    },
    ManagedPolicyArns: Match.absent(),
  });
});

test('there is no NAT gateway, and containers get no public address', () => {
  template.resourceCountIs('AWS::EC2::NatGateway', 0);
  template.resourceCountIs('AWS::EC2::Subnet', 4);
  template.allResourcesProperties('AWS::ECS::Service', {
    NetworkConfiguration: { AwsvpcConfiguration: { AssignPublicIp: 'DISABLED' } },
  });
});

test('all seven VPC endpoints exist', () => {
  template.resourceCountIs('AWS::EC2::VPCEndpoint', 7);
});

test('no security group accepts the whole internet', () => {
  const groups = JSON.stringify([
    ...Object.values(template.findResources('AWS::EC2::SecurityGroup')).map(
      (group) => group.Properties.SecurityGroupIngress ?? [],
    ),
    ...Object.values(template.findResources('AWS::EC2::SecurityGroupIngress')),
  ]);
  assert.equal(groups.includes('0.0.0.0/0'), false);
});

test('each security group accepts only the expected sources', () => {
  const rules = Object.values(template.findResources('AWS::EC2::SecurityGroupIngress')).map(
    ({ Properties: rule }) => {
      const nameOf = (id: object) => /Network(\w+?)SecurityGroup/.exec(JSON.stringify(id))?.[1];
      const source = rule.SourcePrefixListId
        ? 'CloudFront'
        : nameOf(rule.SourceSecurityGroupId);
      return `${source} -> ${nameOf(rule.GroupId)}:${rule.ToPort}`;
    },
  );
  assert.deepEqual(rules.sort(), [
    'Api -> Endpoint:443',
    'CloudFront -> LoadBalancer:80',
    'LoadBalancer -> Api:3000',
    'Worker -> Endpoint:443',
  ]);
});

test('containers use the smallest Fargate size and the commit image', () => {
  template.resourceCountIs('AWS::ECS::TaskDefinition', 2);
  template.allResourcesProperties('AWS::ECS::TaskDefinition', { Cpu: '256', Memory: '512' });
  const images = JSON.stringify(template.findResources('AWS::ECS::TaskDefinition'));
  assert.equal(images.match(/:abc123/g)?.length, 2);
});

test('the API gets its secret from Secrets Manager', () => {
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: [
      Match.objectLike({ Secrets: [Match.objectLike({ Name: 'ORIGIN_SECRET' })] }),
    ],
  });
});

test('every log group expires', () => {
  template.allResourcesProperties('AWS::Logs::LogGroup', { RetentionInDays: 7 });
});

test('alarms watch the dead-letter queue and the Lambda', () => {
  for (const MetricName of ['ApproximateNumberOfMessagesVisible', 'Errors']) {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      MetricName,
      Threshold: 0,
      ComparisonOperator: 'GreaterThanThreshold',
      AlarmActions: Match.anyValue(),
    });
  }
});

test('a budget alert is created before the app', () => {
  foundation.resourceCountIs('AWS::Budgets::Budget', 1);
  assert.deepEqual(appStack.dependencies, [foundationStack]);
});

test('the local foundation has both image repositories and no budget', () => {
  const localRepositories = Template.fromStack(localFoundation);
  localRepositories.resourceCountIs('AWS::ECR::Repository', 2);
  localRepositories.resourceCountIs('AWS::Budgets::Budget', 0);
});

test('on AWS, containers use the real AWS endpoints', () => {
  assert.equal(containerEnvironment(template).includes('AWS_ENDPOINT_URL'), false);
});

test('locally, both containers reach the emulator and the API signs links for the browser', () => {
  const names = containerEnvironment(local);
  assert.equal(names.filter((name) => name === 'AWS_ENDPOINT_URL').length, 2);
  assert.equal(names.filter((name) => name === 'AWS_ENDPOINT_URL_S3').length, 1);
});

test('on AWS, containers pull from the ECR address; locally, from the address images were pushed to', () => {
  const imageOf = (stack: Template) =>
    JSON.stringify(
      Object.values(stack.findResources('AWS::ECS::TaskDefinition')).map(
        (definition) => definition.Properties.ContainerDefinitions[0].Image,
      ),
    );
  assert.match(imageOf(template), /\.dkr\.ecr\./);
  assert.doesNotMatch(imageOf(local), /\.dkr\.ecr\./);
  assert.match(imageOf(local), /localhost:4566\//);
});

test('locally, the services run behind CloudFront with alarms but no email', () => {
  local.resourceCountIs('AWS::ECS::Service', 2);
  local.resourceCountIs('AWS::ElasticLoadBalancingV2::LoadBalancer', 1);
  local.resourceCountIs('AWS::SecretsManager::Secret', 1);
  local.resourceCountIs('AWS::CloudFront::Distribution', 1);
  local.resourceCountIs('AWS::CloudWatch::Alarm', 2);
  local.resourceCountIs('AWS::SNS::Subscription', 0);
});

test('locally, the dashboard files are uploaded by a script, without helper Lambdas', () => {
  local.resourceCountIs('Custom::CDKBucketDeployment', 0);
  local.resourceCountIs('Custom::S3AutoDeleteObjects', 0);
});

test('locally, CloudFront sends API calls to the emulator with the secret header', () => {
  local.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      Origins: Match.arrayWith([
        Match.objectLike({
          DomainName: 'aws',
          CustomOriginConfig: Match.objectLike({ HTTPPort: 80 }),
          OriginCustomHeaders: [Match.objectLike({ HeaderName: 'x-origin-secret' })],
        }),
      ]),
    }),
  });
});

test('cdk destroy removes everything that stores data', () => {
  const stores = ['AWS::S3::Bucket', 'AWS::DynamoDB::GlobalTable', 'AWS::SecretsManager::Secret'];
  for (const type of stores) template.allResources(type, { DeletionPolicy: 'Delete' });
  foundation.allResources('AWS::ECR::Repository', { DeletionPolicy: 'Delete' });
});
