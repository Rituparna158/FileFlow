# FileFlow

A small file-processing platform on AWS. Upload a PDF, PNG or JPG from a web dashboard, and a background worker creates a thumbnail (images) or extracts the page count and metadata (PDFs).

## Planned stack

- **Frontend:** React, TypeScript, Vite
- **API and worker:** Node.js, TypeScript, ECS Fargate
- **Messaging:** S3 events, EventBridge, Lambda, SQS with a dead-letter queue
- **Data:** S3, DynamoDB
- **Infrastructure:** AWS CDK v2
- **Local development:** Docker Compose and Floci

## Run locally

You need Node.js 22 or later and Docker running.

```
npm install
npm run local:start
```

`local:start` starts Floci, creates the AWS resources in it, and checks them. Floci is started without persistent storage, so run it again after a restart.

Then start the API, worker and dashboard:

```
npm run dev
```

Open http://localhost:5173 and upload a file. See [docs/TESTING.md](docs/TESTING.md) for what to test.

### Run the app in Docker

This runs the same images that AWS will use. Stop `npm run dev` first, because both use port 5173.

```
npm run app:up
```

- `npm run app:logs`: follow the API and worker logs
- `npm run app:down`: stop the app and keep Floci running

Run `npm run app:up` again after changing code or after `npm run local:start`.

Other commands:

- `npm run app:check`: test the running app from upload to download
- `npm run samples`: create good and bad test files in `samples/`
- `npm run upload -- path/to/photo.png`: upload a file from the terminal
- `npm run local:queues`: count the messages in the job queue and dead-letter queue
- `npm test`: run the automated tests
- `npm run typecheck`: check the TypeScript types
- `npm run local:check`: check the resources again
- `npm run local:logs`: follow the Floci logs
- `npm run local:down`: stop everything and delete the local data

See [docs/PLAN.md](docs/PLAN.md) for the plan, [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) for the AWS setup and [docs/compatibility.md](docs/compatibility.md) for emulator differences.

