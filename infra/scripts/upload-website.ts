// Copies the built dashboard to the website bucket. On AWS, CDK's BucketDeployment does this.
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const buildFolder = fileURLToPath(new URL('../../apps/web/dist', import.meta.url));
const outputsFile = new URL('../local/outputs.json', import.meta.url);

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const bucket: string | undefined = JSON.parse(readFileSync(outputsFile, 'utf8')).FileFlowApp
  ?.WebsiteBucketName;
if (!bucket) throw new Error('No website bucket: run `npm run local:hosting` first');

const s3 = new S3Client({ forcePathStyle: true });
const files = readdirSync(buildFolder, { recursive: true, withFileTypes: true }).filter((entry) =>
  entry.isFile(),
);

for (const file of files) {
  const path = join(file.parentPath, file.name);
  const key = relative(buildFolder, path).replaceAll('\\', '/');
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: readFileSync(path),
      ContentType: CONTENT_TYPES[extname(path)] ?? 'application/octet-stream',
    }),
  );
  console.log(`Uploaded ${key}`);
}
console.log(`Uploaded ${files.length} files to ${bucket}`);
