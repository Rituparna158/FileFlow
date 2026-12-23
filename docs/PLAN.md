# FileFlow: detailed plan and study guide

**Approach:** build against real AWS APIs from day one, running on Floci (a free local emulator). Deploy to AWS once the local flow works.

**How to use this file:** for each phase, read "Learn", build the steps, then tick "Done when".

## The flow in plain words
1. The browser asks the API for an upload link. The API saves a `pending` job in DynamoDB and returns a presigned S3 URL.
2. The browser uploads the file straight to S3. The API never touches the file.
3. S3 tells EventBridge "a file was created". An EventBridge rule starts the Lambda.
4. The Lambda checks the file and puts a job message in SQS.
5. The worker takes the message, sets the job to `processing`, creates the output, saves it to S3 and sets `completed`.
6. If the worker fails 3 times, SQS moves the message to the dead-letter queue (DLQ) and an alarm fires.
7. The dashboard asks the API for job status every few seconds.

## Concepts, with a web developer comparison
- **S3:** file storage addressed by key, not a real folder tree.
- **Presigned URL:** a temporary link that allows one specific action, such as uploading one file for 5 minutes.
- **EventBridge:** an event router. Rules decide which service receives which event.
- **Lambda:** a function AWS runs when an event arrives. No server to manage.
- **SQS:** a to-do list between services. A message can arrive twice, so the worker must handle repeats safely (idempotency).
- **Visibility timeout:** how long a message stays hidden while a worker is busy with it.
- **DLQ:** where messages go after repeated failures, so they are not lost or retried forever.
- **DynamoDB:** a key-value database. You design keys around the queries you need. A GSI is a second way to look up the same data.
- **ECR / ECS Fargate:** ECR stores Docker images; Fargate runs them without you managing servers.
- **ALB:** the HTTP entry point that forwards requests to healthy API containers.
- **CloudFront:** a CDN that gives the React app and `/api/*` one HTTPS domain.
- **VPC, subnets, security groups:** your private network, its sections, and the firewall on each resource.
- **IAM role:** the temporary identity a service uses. Give it only the permissions it needs.
- **CDK:** AWS resources written in TypeScript. It generates CloudFormation, which creates them.

## Project structure
- `apps/web`: React dashboard
- `apps/api`: Express API
- `apps/worker`: SQS worker
- `apps/validator`: Lambda
- `packages/shared`: job types, AWS clients, logger
- `infra`: CDK app, plus `infra/local/docker-compose.yml`
- `docs`: this plan, `compatibility.md`, notes and screenshots

## Key decisions
- **Status:** `pending → processing → completed | failed`. DynamoDB conditional updates block backward moves. Only Retry moves `failed → pending`.
- **S3 key:** `uploads/<jobId>/<filename>`, so every service can find and log the `jobId`.
- **Invalid file type or size:** the Lambda marks the job `failed` and does not queue it.
- **Corrupt file:** it passes the Lambda, fails in the worker 3 times, is marked `failed` and goes to the DLQ.
- **Retry:** the API sends a new SQS message for the same `jobId`. No second upload.
- **Config:** `AWS_ENDPOINT_URL` is set locally and unset on AWS.

## Stage 1: local (free, no AWS account)

### Phase 1: setup and local resources (`feat/local-setup`)
- **Learn:** S3, SQS, DLQ, DynamoDB keys, CDK stacks.
- [x] npm workspaces, TypeScript, `.gitignore`, `.env.example`
- [x] Floci 2.7.0 in Docker Compose with the Docker socket mounted
- [x] CDK stack: uploads and outputs buckets, queue, DLQ, table with GSI; files expire after 7 days
- [x] Deploy it to Floci with `cdklocal`
- **Done when:** one command starts Floci, and the buckets, queues and table are listed.

### Phase 2: API (`feat/api`)
- **Learn:** presigned URLs, CORS, conditional writes.
- [x] `POST /api/jobs`: create the job, return the upload URL
- [x] S3 client uses path-style addressing only when `AWS_ENDPOINT_URL` is set
- [x] `GET /api/jobs` and `GET /api/jobs/:id`
- [x] `GET /api/jobs/:id/download`: presigned download URL
- [x] `POST /api/jobs/:id/retry` and `GET /health`
- **Done when:** a file uploads with `curl` using the returned URL.
- **Watch out:** a presigned URL must use a host the browser can reach. Inside Docker, the API sees Floci under a different hostname than the browser does.

### Phase 3: processing (`feat/processing`)
- **Learn:** EventBridge rules, Lambda, visibility timeout, idempotency.
- [x] EventBridge rule on the bucket name and `uploads/` prefix
- [x] Validator Lambda: check type and size, send the job to SQS
- [x] Worker: `sharp` thumbnails; `pdf-lib` page count and metadata
- [x] JSON logs with `jobId` on every line
- **Done when:** an upload becomes `completed` with no manual step.

### Phase 4: dashboard (`feat/dashboard`)
- **Learn:** direct browser-to-S3 upload, polling.
- [x] Upload form, job list, status badges, download and retry buttons
- **Done when:** the full flow works from the browser.

### Phase 5: local testing (`feat/local-testing`)
- [x] PNG, JPG and PDF complete
- [x] Broken file is `failed` and its message is in the DLQ
- [x] The same message processed twice gives one correct result
- [x] Web, API and worker run in Docker Compose
- [x] `docs/compatibility.md` lists emulator differences
- [ ] Optional, at the end: AWS Emulator as a second check in CI
- **Done when:** all the checks above pass from a clean start.

## Stage 2: AWS (costs money while running)

### Phase 6: AWS infrastructure (`feat/aws-infra`)
- **Learn:** VPC, security groups, IAM roles, ECS, ALB, CloudFront.
- [ ] Root MFA, a non-root login and a budget alert, before any deploy
- [ ] Install AWS CLI, sign in, run `cdk bootstrap`
- [x] Network: 2 AZs, public and isolated subnets, `natGateways: 0`, VPC endpoints
- [x] ECR repositories; images tagged with the Git commit SHA
- [x] ECS API and worker services, one task role each, built with `grant*`
- [x] ALB that accepts traffic from CloudFront only
- [x] CloudFront with a private S3 origin and `/api/*` to the ALB
- [x] Secrets Manager, log retention, alarms on the DLQ and Lambda errors
- **Done when:** `cdk synth` and `cdk diff` are clean and reviewed.
- **Watch out:** ECR must exist and hold the images before the ECS services start.

### Phase 7: deploy and prove it (`feat/aws-deploy`)
- [ ] Deploy and repeat the Phase 5 tests on the CloudFront URL
- [ ] Broken file triggers the DLQ alarm
- [ ] Trace one `jobId` across API, Lambda and worker in CloudWatch Logs Insights
- [ ] Prove one IAM denial
- [ ] Save screenshots, then run `cdk destroy` and check nothing is left
- **Done when:** every "Done when" item in the assignment has evidence.

## Working fast
- **Branches:** start each phase from `development` and merge back by pull request. Merge to `main` at the end of each stage.
- **Each piece:** I write it, explain what it does and why, you run it, then you commit.
- **Study:** read only the concepts for the current phase. Write 3 lines in your own words in `docs/notes.md`.
- **If time runs short:** keep the dashboard plain. Do not cut the DLQ, alarm, IAM or tracing, because the assignment checks them.
- **Start now:** ask for AWS sandbox access today, since it can block Stage 2.

## Questions you should be able to answer
- Why does the browser upload straight to S3?
- Why use SQS between the Lambda and the worker?
- Why is validation in Lambda but processing in ECS?
- What happens if the same message arrives twice?
- How do private tasks reach S3 and SQS without internet access?

## Please confirm
- Is there an AWS sandbox account, and which region?
- What is the deadline?
