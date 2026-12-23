import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';

export class UploadReader {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  async readFirstBytes(key: string, count: number): Promise<Uint8Array> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${count - 1}` }),
    );
    if (!Body) throw new Error('S3 returned an empty response');
    return Body.transformToByteArray();
  }
}
