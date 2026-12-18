# Emulator compatibility notes

Differences between the local emulator and AWS found while building FileFlow.

**Emulator:** Floci 2.7.0 (`floci/floci:2.7.0`), deployed with `aws-cdk-local` 3.1.0 and `aws-cdk` 2.1151.0.

## 1. CDK helper Lambdas cannot report back to Floci

- **Seen:** deploying a bucket with `autoDeleteObjects: true` failed with `connect ECONNREFUSED 172.20.0.2:443`.
- **Cause:** CDK's helper Lambda sends its result over HTTPS on port 443. Floci listens on HTTP port 4566.
- **What we did:**
  - `autoDeleteObjects` is off when deploying with `-c local=true`, and on for AWS.
  - EventBridge notifications are set directly on the CloudFormation bucket resource. CDK's `eventBridgeEnabled` option also uses a helper Lambda, so we avoided it without testing it. The direct setting is used both locally and on AWS.

## 2. Queue URLs use the Docker hostname

- **Seen:** stack outputs show `http://aws:4566/...` instead of `http://localhost:4566/...`.
- **Cause:** `FLOCI_HOSTNAME: aws` makes Floci return addresses that Lambda containers can reach.
- **Effect:** the AWS SDK works from the laptop when its endpoint is set to `http://localhost:4566`. Opening the queue URL directly from the laptop does not.

- **Links for the browser:** in Docker Compose, the API uses `AWS_ENDPOINT_URL_S3=http://localhost:4566`, because the browser cannot reach the `aws` hostname. On AWS this variable is not set.

## 3. Presigned upload links are not fully checked

- **Seen:** a link signed for `image/png` accepted an upload sent as `text/html`. AWS should refuse it with a 403 error, because the content type is part of the signature.
- **Effect:** locally, only the Lambda catches a wrong file. Test the refusal and the 5-minute expiry on AWS.

## 4. Tooling

- `cdklocal` 3.1.0 prints a deprecation warning. It still works with the versions above.
