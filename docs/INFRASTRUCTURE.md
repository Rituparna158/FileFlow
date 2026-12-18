# The AWS infrastructure

Everything is defined with CDK in `infra/`. Nothing here has been deployed to a real AWS account yet.

## The picture

```
Browser -> CloudFront -> S3 (dashboard files)
                      -> load balancer -> API container
Browser -> S3 (upload) -> EventBridge -> Lambda -> SQS -> worker container
                                                    |-> dead-letter queue -> alarm -> email
```

## Two stacks

1. **FileFlowFoundation:** the budget alert and the image storage (ECR). It comes first, because ECS can only start containers whose images already exist.
2. **FileFlowApp:** everything that runs. Locally, only its storage and Lambda are created.

## Which file does what

- `foundation-stack.ts`: budget alert and ECR
- `app-stack.ts`: connects all the parts below
- `storage.ts`: buckets, queues and table
- `upload-validator.ts`: the Lambda and its EventBridge rule
- `network.ts`: VPC, subnets, endpoints and security groups
- `container-service.ts`: how one container runs, shared by the API and the worker
- `api-service.ts`: API container, its permissions and the load balancer
- `worker-service.ts`: worker container and its permissions
- `website.ts`: CloudFront and the dashboard files
- `monitoring.ts`: alarms and alert emails
- `permissions.ts`, `logs.ts`, `image-tag.ts`: small helpers

## Why it is built this way

- **No NAT gateway:** the containers have no internet access. They reach AWS services through VPC endpoints.
- **Secret header:** the load balancer accepts any CloudFront address, including other people's sites. Our CloudFront adds a secret header, and the API refuses calls without it.
- **Port 80 only on the load balancer:** port 443 needs a domain name and a certificate. Users still get HTTPS from CloudFront. The part between CloudFront and the load balancer is plain HTTP.
- **Permissions:** each role lists exact actions. Three exceptions:
  - `ecr:GetAuthorizationToken` only works with resource `*`
  - object permissions end in `uploads/*` or `outputs/*`, and table permissions include its indexes
  - CDK creates helper Lambdas that copy the dashboard files and empty the buckets. CDK chooses their broader permissions

## Check it without an AWS account

`npm test -w infra` builds the AWS templates and checks the rules above.

## Deploy it (costs money while it runs)

The load balancer, the containers and the five interface endpoints are billed for every hour they exist.

1. Create `.env.aws` with `ALERT_EMAIL=<your email>`. Git ignores this file.
2. Sign in to AWS and choose a region, then run `npx cdk bootstrap` in `infra` once.
3. `npm run aws:foundation`
4. Commit everything, then `npm run aws:images`. Images are tagged with the commit.
5. `npm run aws:deploy`, without making a new commit in between. Open the `AppUrl` it prints.
6. Confirm the email from AWS, or the alarms cannot reach you.
7. `npm run aws:destroy` at the end of each session.
