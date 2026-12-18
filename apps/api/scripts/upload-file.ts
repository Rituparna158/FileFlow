import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { getContentType } from '@fileflow/shared/job';

const apiUrl = process.env.API_URL ?? 'http://localhost:3000';

async function request(url: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
}

const filePath = process.argv[2];
if (!filePath) throw new Error('Usage: npm run upload -- <path to a PDF, PNG or JPG>');

const fullPath = resolve(process.env.INIT_CWD ?? '.', filePath);
const fileName = basename(fullPath);
const contentType = getContentType(fileName) ?? 'application/octet-stream';
const body = await readFile(fullPath);

const created = await request(`${apiUrl}/api/jobs`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ fileName, contentType }),
});
const { job, uploadUrl } = (await created.json()) as {
  job: { jobId: string };
  uploadUrl: string;
};
console.log(`1. Job created:  ${job.jobId}`);

await request(uploadUrl, { method: 'PUT', headers: { 'content-type': contentType }, body });
console.log(`2. Uploaded:     ${fileName} (${body.length} bytes) straight to S3`);

const current = await request(`${apiUrl}/api/jobs/${job.jobId}`);
console.log('3. Job status: ', await current.json());
