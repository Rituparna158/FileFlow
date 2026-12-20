import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createLogger, type Job } from '@fileflow/shared';
import sharp from 'sharp';
import { JobProcessor } from '../src/job-processor.js';

let job: Job;
let input: Uint8Array;
let savedKeys: string[];
let processor: JobProcessor;

beforeEach(async () => {
  job = {
    jobId: 'job-1',
    fileName: 'photo.png',
    contentType: 'image/png',
    status: 'pending',
    uploadKey: 'uploads/job-1/photo.png',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  input = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'teal' } })
    .png()
    .toBuffer();
  savedKeys = [];

  processor = new JobProcessor(
    {
      changeStatus: async (_id, status, result = {}) => {
        if (job.status === 'completed' || job.status === 'failed') return undefined;
        job = { ...job, ...result, status };
        return job;
      },
    },
    {
      readUpload: async () => input,
      saveOutput: async (key) => void savedKeys.push(key),
    },
    createLogger('worker-test'),
  );
});

test('completes a job and saves its output', async () => {
  assert.equal(await processor.process('job-1', 1), true);
  assert.equal(job.status, 'completed');
  assert.equal(job.outputKey, 'outputs/job-1/thumbnail.png');
});

test('processing the same message twice does the work once', async () => {
  await processor.process('job-1', 1);
  assert.equal(await processor.process('job-1', 2), true);
  assert.equal(savedKeys.length, 1);
});

test('keeps trying a broken file until the last attempt, then marks it failed', async () => {
  input = Buffer.from('broken');

  assert.equal(await processor.process('job-1', 1), false);
  assert.equal(job.status, 'processing');

  assert.equal(await processor.process('job-1', 3), false);
  assert.equal(job.status, 'failed');
  assert.equal(job.error, 'The image could not be read after 3 attempts');
});

test('hides the details of an unexpected error from the user', async () => {
  processor = new JobProcessor(
    { changeStatus: async (_id, status, result = {}) => (job = { ...job, ...result, status }) },
    {
      readUpload: async () => {
        throw new Error('connect ECONNREFUSED 10.0.0.5:443');
      },
      saveOutput: async () => {},
    },
    createLogger('worker-test'),
  );

  await processor.process('job-1', 3);
  assert.equal(job.error, 'Processing failed after 3 attempts');
});
