import { execFileSync } from 'node:child_process';

const EMULATOR_LABEL = 'floci_emulator=floci-aws';
const REGISTRY_VOLUME = 'floci-aws-ecr-registry-data';

function docker(args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim();
}

const containers = docker(['ps', '--all', '--quiet', '--filter', `label=${EMULATOR_LABEL}`])
  .split('\n')
  .filter(Boolean);
if (containers.length > 0) docker(['rm', '--force', ...containers]);

const volumes = docker(['volume', 'ls', '--format', '{{.Name}}']).split('\n');
if (volumes.includes(REGISTRY_VOLUME)) docker(['volume', 'rm', REGISTRY_VOLUME]);

console.log(`Removed ${containers.length} emulator containers and the stored images`);
