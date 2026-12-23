import { execFileSync } from 'node:child_process';

/** Images are tagged with the Git commit they were built from. */
export function getImageTag(): string {
  return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim();
}
