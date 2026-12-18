// Builds the API and worker images from the current commit and pushes them to ECR.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DescribeImagesCommand, ECRClient, GetAuthorizationTokenCommand } from '@aws-sdk/client-ecr';
import { getImageTag } from '../lib/image-tag.js';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const ecr = new ECRClient();
const tag = getImageTag();

function run(command: string, args: string[], input?: string) {
  execFileSync(command, args, {
    cwd: projectRoot,
    input,
    stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
}

function checkEverythingIsCommitted() {
  const changes = execFileSync('git', ['status', '--porcelain'], {
    cwd: projectRoot,
    encoding: 'utf8',
  });
  if (changes) throw new Error('Commit your changes first: images are tagged with the commit');
}

async function logIn(): Promise<string> {
  const { authorizationData } = await ecr.send(new GetAuthorizationTokenCommand());
  const { authorizationToken, proxyEndpoint } = authorizationData?.[0] ?? {};
  if (!authorizationToken || !proxyEndpoint) throw new Error('ECR did not return a login');

  const password = Buffer.from(authorizationToken, 'base64').toString().replace(/^AWS:/, '');
  const registry = new URL(proxyEndpoint).host;
  run('docker', ['login', '--username', 'AWS', '--password-stdin', registry], password);
  return registry;
}

async function isPushed(repositoryName: string): Promise<boolean> {
  try {
    await ecr.send(new DescribeImagesCommand({ repositoryName, imageIds: [{ imageTag: tag }] }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'ImageNotFoundException') return false;
    throw error;
  }
}

checkEverythingIsCommitted();
const registry = await logIn();

for (const app of ['api', 'worker']) {
  const repository = `fileflow-${app}`;
  if (await isPushed(repository)) {
    console.log(`${repository}:${tag} is already in ECR`);
    continue;
  }
  const image = `${registry}/${repository}:${tag}`;
  run('docker', ['build', '--platform', 'linux/amd64', '-f', `apps/${app}/Dockerfile`, '-t', image, '.']);
  run('docker', ['push', image]);
  console.log(`Pushed ${image}`);
}
