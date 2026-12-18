// Tests a running FileFlow app from the outside, the same way a browser uses it.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { createSqsClient, requireEnv } from '@fileflow/shared';
import { getContentType, type Job } from '@fileflow/shared/job';

const appUrl = process.env.APP_URL ?? 'http://localhost:5173';
const JOB_TIMEOUT_MS = 90_000;
const DLQ_TIMEOUT_MS = 30_000;

const sqs = createSqsClient();
const deadLetterQueueUrl = requireEnv('DEAD_LETTER_QUEUE_URL');
let failed = false;

function report(label: string, ok: boolean, detail = '') {
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : ` (${detail})`}`);
}

async function check(label: string, test: () => Promise<void>) {
  try {
    await test();
    report(label, true);
  } catch (error) {
    report(label, false, error instanceof Error ? error.message : String(error));
  }
}

function expect(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`expected ${expected}, got ${actual}`);
}

function callApi(path: string, options?: RequestInit) {
  return fetch(`${appUrl}/api/jobs${path}`, options);
}

function createJob(fileName: string, contentType = getContentType(fileName)) {
  return callApi('', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fileName, contentType }),
  });
}

function readSample(fileName: string) {
  return readFile(new URL(`../../samples/${fileName}`, import.meta.url));
}

async function upload(fileName: string): Promise<string> {
  const body = await readSample(fileName);
  const response = await createJob(fileName);
  expect(response.status, 201);
  const { job, uploadUrl } = (await response.json()) as { job: Job; uploadUrl: string };
  const uploaded = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'content-type': job.contentType },
    body,
  });
  expect(uploaded.status, 200);
  return job.jobId;
}

async function waitForResult(jobId: string): Promise<Job> {
  const deadline = Date.now() + JOB_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const job = (await (await callApi(`/${jobId}`)).json()) as Job;
    if (job.status === 'completed' || job.status === 'failed') return job;
    await sleep(1000);
  }
  throw new Error(`job ${jobId} did not finish in ${JOB_TIMEOUT_MS / 1000} seconds`);
}

async function processSample(fileName: string): Promise<Job> {
  return waitForResult(await upload(fileName));
}

async function download(job: Job): Promise<Response> {
  const response = await callApi(`/${job.jobId}/download`);
  expect(response.status, 200);
  const { downloadUrl } = (await response.json()) as { downloadUrl: string };
  const file = await fetch(downloadUrl);
  expect(file.status, 200);
  return file;
}

async function retry(job: Job): Promise<number> {
  return (await callApi(`/${job.jobId}/retry`, { method: 'POST' })).status;
}

async function countDeadLetters(): Promise<number> {
  const { Attributes } = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: deadLetterQueueUrl,
      AttributeNames: ['ApproximateNumberOfMessages'],
    }),
  );
  return Number(Attributes?.ApproximateNumberOfMessages ?? 0);
}

async function waitForDeadLetters(expected: number) {
  const deadline = Date.now() + DLQ_TIMEOUT_MS;
  while ((await countDeadLetters()) < expected) {
    if (Date.now() > deadline) throw new Error(`found ${await countDeadLetters()} messages`);
    await sleep(1000);
  }
}

console.log(`Testing ${appUrl}\n`);
const deadLettersBefore = await countDeadLetters();

await check('Dashboard opens', async () => {
  const response = await fetch(appUrl);
  expect(response.status, 200);
  expect((await response.text()).includes('<div id="root">'), true);
});
await check('Unsupported file type is refused', async () => {
  expect((await createJob('notes.txt', 'application/pdf')).status, 400);
});
await check('Unknown job returns 404', async () => {
  expect((await callApi('/00000000-0000-4000-8000-000000000000')).status, 404);
});

for (const fileName of ['photo.png', 'photo.jpg']) {
  await check(`${fileName} becomes a smaller picture`, async () => {
    const job = await processSample(fileName);
    expect(job.status, 'completed');
    const file = await download(job);
    expect(file.headers.get('content-type')?.startsWith('image/'), true);
    const original = await readSample(fileName);
    const thumbnail = await file.arrayBuffer();
    expect(thumbnail.byteLength > 0 && thumbnail.byteLength < original.byteLength, true);
    expect(await retry(job), 409);
  });
}
await check('report.pdf gives its page count', async () => {
  const job = await processSample('report.pdf');
  expect(job.status, 'completed');
  const details = (await (await download(job)).json()) as { pageCount?: number };
  expect(details.pageCount, 3);
});

for (const fileName of ['fake.png', 'empty.pdf', 'too-large.png']) {
  await check(`${fileName} is rejected and cannot be retried`, async () => {
    const job = await processSample(fileName);
    expect(job.status, 'failed');
    expect(job.rejected, true);
    expect(await retry(job), 409);
  });
}

await check('broken.png and broken.pdf fail after 3 attempts', async () => {
  const jobs = await Promise.all(['broken.png', 'broken.pdf'].map(processSample));
  for (const job of jobs) {
    expect(job.status, 'failed');
    expect(job.error, 'Processing failed after 3 attempts');
  }
});
await check('Both broken files reach the dead-letter queue', () =>
  waitForDeadLetters(deadLettersBefore + 2),
);

process.exitCode = failed ? 1 : 0;
