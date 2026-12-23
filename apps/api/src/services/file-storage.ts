import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { ContentType } from '@fileflow/shared';

const URL_LIFETIME_SECONDS = 5 * 60;

export class FileStorage {
  constructor(
    private readonly client: S3Client,
    private readonly uploadsBucket: string,
    private readonly outputsBucket: string,
  ) {}

  createUploadUrl(key: string, contentType: ContentType): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.uploadsBucket,
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: URL_LIFETIME_SECONDS,
      signableHeaders: new Set(['content-type']),
    });
  }

  createDownloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.outputsBucket,
      Key: key,
      ResponseContentDisposition: 'attachment',
    });
    return getSignedUrl(this.client, command, { expiresIn: URL_LIFETIME_SECONDS });
  }
}
