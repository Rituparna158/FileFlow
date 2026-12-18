import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import type { ProcessedFile } from './processors/index.js';

export class FileStore {
  constructor(
    private readonly client: S3Client,
    private readonly uploadsBucket: string,
    private readonly outputsBucket: string,
  ) {}

  async readUpload(key: string): Promise<Uint8Array> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.uploadsBucket, Key: key }),
    );
    if (!Body) throw new Error('S3 returned an empty response');
    return Body.transformToByteArray();
  }

  async saveOutput(key: string, { body, contentType }: ProcessedFile): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.outputsBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }
}
