# Testing FileFlow, phase by phase

## Before you start

```
npm run local:start
npm run samples
npm run dev
```

- `local:start` starts Floci and creates the AWS resources in it.
- `samples` creates good and bad test files in the `samples` folder.
- `dev` starts the API, worker and dashboard together. Stop them with `Ctrl+C`.

Open http://localhost:5173.

To run the full test automatically, use `npm run app:check` while the app is running. It uploads the good and bad samples, waits for the results and prints `PASS` or `FAIL` for each check.

To test the Docker version instead, replace `npm run dev` with `npm run app:up`. The address is the same.

## The flow

1. **Dashboard → API:** "I want to upload `photo.png`." The API saves a `pending` job and returns an upload link.
2. **Dashboard → S3:** the browser uploads the file straight to S3.
3. **S3 → EventBridge → Lambda:** S3 announces the new file and the validator Lambda starts.
4. **Lambda → SQS:** the Lambda checks the size and the first bytes of the file. A good file is queued. A bad file is marked `failed`.
5. **SQS → worker:** the worker sets the job to `processing`, creates the output, saves it to S3 and sets `completed`.
6. **Dashboard → API:** the page asks for the job list every 2 seconds.

## Phase 1: the AWS resources

Run `npm run local:check`. You should see 8 `PASS` lines.

## Phase 2: the API

Open http://localhost:5173/api/jobs to see the jobs as JSON. Run `npm test` for the automated tests.

## Phase 3: the processing

Upload each file from `samples` in the dashboard:

- `photo.png`, `photo.jpg`: `completed`, downloads a small image
- `report.pdf`: `completed`, downloads a JSON file with 3 pages and the title
- `fake.png`: `failed`, "The file content does not match its type"
- `empty.pdf`: `failed`, "The file is empty"
- `broken.png`, `broken.pdf`: `processing`, then `failed` after about 10 to 15 seconds and 3 attempts

Then run `npm run local:queues`. Each broken file adds one message to the dead-letter queue.

To follow one job, copy its `jobId` from http://localhost:5173/api/jobs and search for it in:

- the `npm run dev` terminal, for the API and worker logs
- `npm run local:logs`, for the Lambda logs

## Phase 4: the dashboard

- Drag several files onto the upload area: they upload one after another
- Choose `too-large.png`: "The file is larger than 20 MB"
- Drop a `.txt` file: "Only PDF, PNG and JPG files are supported"
- Press Download on a completed job
- Press Retry on `broken.png`: it is processed again and fails again, because the file is still broken

## Phase 5: the app in Docker

1. Stop `npm run dev`, then run `npm run app:up`.
2. Repeat the Phase 3 and Phase 4 tests at http://localhost:5173.
3. Run `docker compose -f infra/local/docker-compose.yml stop worker` and upload `photo.png`. It stays `pending`.
4. Run the same command with `start` instead of `stop`. The job completes.

## Phase 6: the AWS infrastructure

Run `npm test -w infra`. It builds the AWS templates without an account and checks the network, permissions, alarms and clean-up rules. See [INFRASTRUCTURE.md](INFRASTRUCTURE.md).

## What happens if...

### Handled, and tested

- **The user picks a wrong file type or a file that is too large:** the dashboard refuses it before uploading. The API checks the type again, and the Lambda checks the type and size again.
- **A text file is renamed to `.png`:** the Lambda reads its first bytes and rejects it. There is no Retry button, because retrying cannot fix the file.
- **The file is broken inside:** the worker tries 3 times, marks the job `failed`, and SQS moves the message to the dead-letter queue.
- **The worker is down:** the job waits in SQS as `pending`. It is processed when the worker comes back.
- **The worker crashes in the middle of a job:** the message becomes visible again after 2 minutes and is processed again.
- **The worker is stopped for a restart or deployment:** it finishes its current job first, so no job is delayed or loses an attempt.
- **The same message arrives twice:** the worker sees that the job is finished and skips it.
- **The user clicks Retry twice quickly:** the first click works and the second gets a 409 error, so only one retry is queued.
- **The API is down:** the dashboard shows an error, keeps the last list and recovers by itself.

### Not handled yet

- **The user gets an upload link but never uploads:** the job stays `pending`. The user has to upload the file again as a new job.
- **The Lambda keeps failing:** the job stays `pending`. On AWS, an alarm reports Lambda errors.
- **The worker process dies on all 3 attempts:** the message reaches the dead-letter queue, but the job stays `processing`. On AWS, an alarm reports it.
- **A retry succeeds after an earlier failure:** the old message stays in the dead-letter queue until it is removed or expires after 14 days.
- **Login:** there is none. Everyone who opens the dashboard sees every job.

## Try two failures yourself

Stop `npm run dev` and use separate terminals:

```
npm run dev -w apps/api
npm run dev -w apps/web
npm run dev -w apps/worker
```

1. **Worker down:** stop the worker and upload `photo.png`. It stays `pending`. Start the worker and watch it complete. On Windows, `Ctrl+C` can kill the worker instantly, so this may take up to 2 minutes.
2. **API down:** stop the API and watch the dashboard show an error. Start it again and the error disappears.
