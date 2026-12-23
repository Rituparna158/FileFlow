import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  createLogger,
  MAX_UPLOAD_BYTES,
  type Job,
  type JobMessage,
  type JobResult,
} from '@fileflow/shared';
import { UploadValidator } from '../src/upload-validator.js';

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const uploadKey = 'uploads/job-1/photo.png';

let job: Job;
let fileBytes: Buffer;
let messages: JobMessage[];
let failure: JobResult | undefined;
let validator: UploadValidator;

beforeEach(() => {
  job = {
    jobId: 'job-1',
    fileName: 'photo.png',
    contentType: 'image/png',
    status: 'pending',
    uploadKey,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  fileBytes = pngBytes;
  messages = [];
  failure = undefined;

  validator = new UploadValidator(
    {
      findById: async (id) => (id === job.jobId ? job : undefined),
      changeStatus: async (_id, status, result) => {
        failure = result;
        return { ...job, status };
      },
    },
    { readFirstBytes: async () => fileBytes },
    { send: async (message) => void messages.push(message) },
    createLogger('validator-test'),
  );
});

test('queues a valid upload', async () => {
  await validator.validate(uploadKey, 1000);
  assert.deepEqual(messages, [{ jobId: 'job-1', uploadKey }]);
  assert.equal(failure, undefined);
});

test('rejects a file whose content is not what it claims to be', async () => {
  fileBytes = Buffer.from('just text');
  await validator.validate(uploadKey, 9);
  assert.equal(messages.length, 0);
  assert.deepEqual(failure, {
    error: 'The file content does not match its type',
    rejected: true,
  });
});

test('rejects an empty file', async () => {
  await validator.validate(uploadKey, 0);
  assert.equal(failure?.error, 'The file is empty');
});

test('rejects a file that is too large', async () => {
  await validator.validate(uploadKey, MAX_UPLOAD_BYTES + 1);
  assert.equal(failure?.error, 'The file is larger than 20 MB');
});

test('ignores a repeated event for a job that already moved on', async () => {
  job.status = 'completed';
  await validator.validate(uploadKey, 1000);
  assert.equal(messages.length, 0);
  assert.equal(failure, undefined);
});

test('ignores a file that has no job', async () => {
  await validator.validate('uploads/unknown/photo.png', 1000);
  assert.equal(messages.length, 0);
});
