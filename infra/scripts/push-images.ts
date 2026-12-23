// Builds the API and worker images from the current commit and pushes them to ECR.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DescribeImagesCommand,
  DescribeRepositoriesCommand,
  ECRClient,
  GetAuthorizationTokenCommand,
} from '@aws-sdk/client-ecr';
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

/** Logs in to the host of the repository address, which the local emulator reports correctly. */
async function logIn(repositoryUri: string): Promise<void> {
  const { authorizationData } = await ecr.send(new GetAuthorizationTokenCommand());
  const authorizationToken = authorizationData?.[0]?.authorizationToken;
  if (!authorizationToken) throw new Error('ECR did not return a login');

  const password = Buffer.from(authorizationToken, 'base64').toString().replace(/^AWS:/, '');
  const registry = repositoryUri.slice(0, repositoryUri.indexOf('/'));
  run('docker', ['login', '--username', 'AWS', '--password-stdin', registry], password);
}

/** The address comes from ECR itself, because the local emulator uses a different format. */
async function getRepositoryUri(repositoryName: string): Promise<string> {
  const { repositories } = await ecr.send(
    new DescribeRepositoriesCommand({ repositoryNames: [repositoryName] }),
  );
  const uri = repositories?.[0]?.repositoryUri;
  if (!uri) throw new Error(`ECR repository ${repositoryName} not found`);
  return uri;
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

for (const app of ['api', 'worker']) {
  const repository = `fileflow-${app}`;
  if (await isPushed(repository)) {
    console.log(`${repository}:${tag} is already in ECR`);
    continue;
  }
  const repositoryUri = await getRepositoryUri(repository);
  await logIn(repositoryUri);
  const image = `${repositoryUri}:${tag}`;
  // One image per tag, without a separate build record, so the "keep 5 images" rule counts images
  run('docker', [
    'build',
    '--platform',
    'linux/amd64',
    '--provenance=false',
    '-f',
    `apps/${app}/Dockerfile`,
    '-t',
    image,
    '.',
  ]);
  run('docker', ['push', image]);
  console.log(`Pushed ${image}`);
}
