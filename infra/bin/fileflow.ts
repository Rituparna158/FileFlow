import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { App, Tags } from 'aws-cdk-lib';
import { requireEnv } from '@fileflow/shared';
import { AppStack } from '../lib/app-stack.js';
import { FoundationStack } from '../lib/foundation-stack.js';
import { getImageTag } from '../lib/image-tag.js';

const app = new App();

// The local:* npm scripts pass `-c local=true`
if (app.node.tryGetContext('local') === 'true') {
  addLocalStacks();
} else {
  addAwsStacks();
}

function addLocalStacks() {
  const foundation = new FoundationStack(app, 'FileFlowFoundation');
  // `npm run local:hosting` also passes `-c hosting=true`; without it, Docker Compose runs the app
  const withHosting = app.node.tryGetContext('hosting') === 'true';

  new AppStack(app, 'FileFlowApp', {
    isLocal: true,
    hosting: withHosting
      ? {
          apiRepository: foundation.apiRepository,
          workerRepository: foundation.workerRepository,
          imageTag: getImageTag(),
          website: {},
        }
      : undefined,
  });
}

function addAwsStacks() {
  const settingsFile = fileURLToPath(new URL('../../.env.aws', import.meta.url));
  if (existsSync(settingsFile)) process.loadEnvFile(settingsFile);

  // The CDK command sets these from the AWS account you are signed in to
  const env = {
    account: requireEnv('CDK_DEFAULT_ACCOUNT'),
    region: requireEnv('CDK_DEFAULT_REGION'),
  };
  const alertEmail = requireEnv('ALERT_EMAIL');

  const foundation = new FoundationStack(app, 'FileFlowFoundation', { env, alertEmail });
  new AppStack(app, 'FileFlowApp', {
    env,
    hosting: {
      apiRepository: foundation.apiRepository,
      workerRepository: foundation.workerRepository,
      imageTag: getImageTag(),
      website: {
        webBuildFolder: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
        alertEmail,
      },
    },
  });
}

Tags.of(app).add('Project', 'FileFlow');
