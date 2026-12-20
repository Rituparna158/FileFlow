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

## 4. ECR image addresses

- **Seen:** `docker login`, and later ECS starting a task, failed with `lookup 000000000000.dkr.ecr.us-east-1.localhost: no such host`.
- **Cause:** Floci names repositories like AWS (`<account>.dkr.ecr.<region>.localhost:4566/<repo>`). Docker Desktop cannot resolve that name.
- **What we did:**
  - `FLOCI_SERVICES_ECR_URI_STYLE: path` gives addresses like `localhost:4566/<account>/<region>/<repo>`.
  - The push script logs in to the host in the repository's address, because Floci's login answer still names the long one.
  - With `-c local=true`, the task definitions use the short address. On AWS they use the normal ECR address.
- **Also:** Floci ignores `EmptyOnDelete`, and keeps pushed images across restarts. `npm run local:down` removes them, so CloudFormation can create the repositories again.

## 5. CloudFront

With `-c local=true`, the distribution is the same except for:

- **Address:** `http://<distribution id>.cloudfront.localhost:4566`, over HTTP, because Floci runs without TLS. Viewers are allowed on HTTP instead of being redirected to HTTPS.
- **API origin:** `aws`, port 80, instead of the load balancer's DNS name. Floci refuses origins on private addresses unless they are allowlisted by exact name, and the load balancer's name changes with every deploy. Its listener runs on Floci's own port 80, so `FLOCI_SERVICES_CLOUDFRONT_ALLOWED_PRIVATE_ORIGIN_HOSTS: aws` allows it.
- **Dashboard files:** `npm run local:website` uploads them, since `BucketDeployment` uses a helper Lambda (see section 1).
- **Uploads:** the uploads bucket accepts any `http://*.cloudfront.localhost:4566` origin, because browsers send the distribution id in lower case.
- **Alarms:** created without an email subscription.

## 6. Destroying the stacks

- **Seen:** `cdk destroy` failed with `The bucket you tried to delete is not empty` for the uploads, outputs and website buckets.
- **Cause:** `autoDeleteObjects` is off locally (see section 1), so nothing empties the buckets first.
- **What we did:** `npm run local:destroy` empties the three buckets, then runs `cdk destroy --all`. On AWS, `autoDeleteObjects` empties them.

## 7. Tooling

- `cdklocal` 3.1.0 prints a deprecation warning. It still works with the versions above.
