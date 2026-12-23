// Empties the app's buckets so `cdk destroy` can delete them. On AWS, autoDeleteObjects does this.
import { existsSync, readFileSync } from 'node:fs';
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';

const outputsFile = new URL('../local/outputs.json', import.meta.url);
const BUCKET_OUTPUTS = ['UploadsBucketName', 'OutputsBucketName', 'WebsiteBucketName'];

const s3 = new S3Client({ forcePathStyle: true });

async function emptyBucket(bucket: string): Promise<number> {
  let deleted = 0;
  let page;
  do {
    page = await s3.send(new ListObjectsV2Command({ Bucket: bucket }));
    const objects = (page.Contents ?? []).map(({ Key }) => ({ Key }));
    if (objects.length === 0) break;
    await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects } }));
    deleted += objects.length;
  } while (page.IsTruncated);
  return deleted;
}

const outputs = existsSync(outputsFile)
  ? JSON.parse(readFileSync(outputsFile, 'utf8')).FileFlowApp ?? {}
  : {};

for (const name of BUCKET_OUTPUTS) {
  const bucket: string | undefined = outputs[name];
  if (!bucket) continue;
  try {
    console.log(`Emptied ${bucket}: ${await emptyBucket(bucket)} files`);
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchBucket') continue;
    throw error;
  }
}
