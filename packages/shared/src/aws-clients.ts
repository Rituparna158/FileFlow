import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { SQSClient } from '@aws-sdk/client-sqs';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

// Set locally to reach the emulator, unset on AWS.
const endpoint = process.env.AWS_ENDPOINT_URL;

export function createS3Client(): S3Client {
  const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3 ?? endpoint;
  return new S3Client({
    endpoint: s3Endpoint,
    forcePathStyle: Boolean(s3Endpoint),
    // The default adds a checksum of an empty body to presigned URLs, which breaks uploads.
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}

export function createSqsClient(): SQSClient {
  return new SQSClient({ endpoint });
}

export function createDynamoDbClient(): DynamoDBDocumentClient {
  return DynamoDBDocumentClient.from(new DynamoDBClient({ endpoint }), {
    marshallOptions: { removeUndefinedValues: true },
  });
}
