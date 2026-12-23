import { PolicyStatement, type IGrantable } from 'aws-cdk-lib/aws-iam';
import type { IBucket } from 'aws-cdk-lib/aws-s3';

/**
 * `bucket.grantRead()` and `grantPut()` also allow wildcard actions such as s3:GetObject*.
 * This allows exactly one action, on one folder.
 */
export function allowObjects(
  grantee: IGrantable,
  action: 's3:GetObject' | 's3:PutObject',
  bucket: IBucket,
  folder: 'uploads' | 'outputs',
) {
  grantee.grantPrincipal.addToPrincipalPolicy(
    new PolicyStatement({ actions: [action], resources: [bucket.arnForObjects(`${folder}/*`)] }),
  );
}
