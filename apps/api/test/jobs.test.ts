import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createLogger, type Job, type JobMessage, type JobStatus } from '@fileflow/shared';
import request from 'supertest';
import { buildApp } from '../src/app.js';
import { JobService } from '../src/services/job-service.js';

const jobId = '7f0c1f0e-3c55-4c0e-9a53-0d6c5a3f2b11';

let jobs: Map<string, Job>;
let messages: JobMessage[];
let app: ReturnType<typeof buildApp>;
let service: JobService;

function addJob(status: JobStatus, outputKey?: string) {
  jobs.set(jobId, {
    jobId,
    fileName: 'photo.png',
    contentType: 'image/png',
    status,
    uploadKey: `uploads/${jobId}/photo.png`,
    outputKey,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
}

beforeEach(() => {
  jobs = new Map();
  messages = [];

  service = new JobService(
    {
      create: async (job) => void jobs.set(job.jobId, job),
      findById: async (id) => jobs.get(id),
      listRecent: async () => [...jobs.values()],
      changeStatus: async (id, status) => {
        const job = jobs.get(id);
        if (job?.status !== 'failed') return undefined;
        const updated = { ...job, status };
        jobs.set(id, updated);
        return updated;
      },
    },
    {
      createUploadUrl: async (key) => `https://uploads.test/${key}`,
      createDownloadUrl: async (key) => `https://outputs.test/${key}`,
    },
    { send: async (message) => void messages.push(message) },
  );
  app = buildApp(service, createLogger('api-test'));
});

test('creates a pending job with an upload link', async () => {
  const response = await request(app)
    .post('/api/jobs')
    .send({ fileName: 'photo.png', contentType: 'image/png' });

  assert.equal(response.status, 201);
  const { job, uploadUrl } = response.body;
  assert.equal(job.status, 'pending');
  assert.equal(uploadUrl, `https://uploads.test/uploads/${job.jobId}/photo.png`);
  assert.equal(jobs.size, 1);
});

const invalidFiles = [
  { name: 'an unsupported type', fileName: 'virus.exe', contentType: 'application/x-msdownload' },
  { name: 'a mismatched extension', fileName: 'virus.exe', contentType: 'image/png' },
  { name: 'a path in the file name', fileName: '../photo.png', contentType: 'image/png' },
];

for (const { name, ...payload } of invalidFiles) {
  test(`rejects ${name}`, async () => {
    const response = await request(app).post('/api/jobs').send(payload);
    assert.equal(response.status, 400);
    assert.equal(jobs.size, 0);
  });
}

test('returns 404 for an unknown job', async () => {
  const response = await request(app).get(`/api/jobs/${jobId}`);
  assert.equal(response.status, 404);
});

test('does not allow downloading an unfinished job', async () => {
  addJob('processing');
  const response = await request(app).get(`/api/jobs/${jobId}/download`);
  assert.equal(response.status, 409);
});

test('returns a download link for a completed job', async () => {
  addJob('completed', 'outputs/result.png');
  const response = await request(app).get(`/api/jobs/${jobId}/download`);
  assert.equal(response.body.downloadUrl, 'https://outputs.test/outputs/result.png');
});

test('retries a failed job', async () => {
  addJob('failed');
  const response = await request(app).post(`/api/jobs/${jobId}/retry`);
  assert.equal(response.body.status, 'pending');
  assert.deepEqual(messages, [{ jobId, uploadKey: `uploads/${jobId}/photo.png` }]);
});

test('does not retry a rejected file', async () => {
  addJob('failed');
  jobs.set(jobId, { ...jobs.get(jobId)!, rejected: true });
  const response = await request(app).post(`/api/jobs/${jobId}/retry`);
  assert.equal(response.status, 409);
  assert.equal(messages.length, 0);
});

test('does not retry a completed job', async () => {
  addJob('completed', 'outputs/result.png');
  const response = await request(app).post(`/api/jobs/${jobId}/retry`);
  assert.equal(response.status, 409);
  assert.equal(messages.length, 0);
});

test('lists jobs', async () => {
  addJob('completed', 'outputs/result.png');
  const response = await request(app).get('/api/jobs');
  assert.equal(response.body.jobs.length, 1);
});

test('rejects a request without a body', async () => {
  const response = await request(app).post('/api/jobs');
  assert.equal(response.status, 400);
  assert.equal(response.body.message, 'A JSON body is required');
});

test('rejects malformed JSON', async () => {
  const response = await request(app)
    .post('/api/jobs')
    .set('Content-Type', 'application/json')
    .send('{"fileName":');
  assert.equal(response.status, 400);
});

test('rejects an invalid job ID', async () => {
  const response = await request(app).get('/api/jobs/not-a-uuid');
  assert.equal(response.status, 400);
});

test('returns 404 as JSON for an unknown route', async () => {
  const response = await request(app).get('/api/unknown');
  assert.equal(response.status, 404);
  assert.equal(response.body.message, 'Route not found');
});

test('hides internal error details', async () => {
  jobs.get = () => {
    throw new Error('database password is wrong');
  };
  const response = await request(app).get(`/api/jobs/${jobId}`);
  assert.equal(response.status, 500);
  assert.deepEqual(response.body, { message: 'Something went wrong' });
});

test('reports that the API is healthy', async () => {
  const response = await request(app).get('/health');
  assert.deepEqual(response.body, { status: 'ok' });
});

test('with an origin secret, only requests that carry it are accepted', async () => {
  const protectedApp = buildApp(service, createLogger('api-test'), 'the-secret');

  const without = await request(protectedApp).get('/api/jobs');
  const wrong = await request(protectedApp).get('/api/jobs').set('x-origin-secret', 'wrong');
  const correct = await request(protectedApp).get('/api/jobs').set('x-origin-secret', 'the-secret');
  const health = await request(protectedApp).get('/health');

  assert.deepEqual(
    [without.status, wrong.status, correct.status, health.status],
    [403, 403, 200, 200],
  );
});
