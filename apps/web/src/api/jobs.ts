import type { ContentType, Job } from '@fileflow/shared/job';

const JOBS_URL = '/api/jobs';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options).catch(() => undefined);
  if (!response) throw new Error('Cannot reach the server');

  const body = await response.json().catch(() => undefined);
  if (!response.ok) throw new Error(body?.message ?? 'The server is not available');
  return body as T;
}

export async function fetchJobs(): Promise<Job[]> {
  const { jobs } = await request<{ jobs: Job[] }>(JOBS_URL);
  return jobs;
}

export async function uploadFile(file: File, contentType: ContentType): Promise<void> {
  const { uploadUrl } = await request<{ uploadUrl: string }>(JOBS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: file.name, contentType }),
  });

  const upload = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  }).catch(() => undefined);
  if (!upload?.ok) throw new Error('The upload did not finish. Please upload the file again');
}

export async function fetchDownloadUrl(jobId: string): Promise<string> {
  const { downloadUrl } = await request<{ downloadUrl: string }>(`${JOBS_URL}/${jobId}/download`);
  return downloadUrl;
}

export async function retryJob(jobId: string): Promise<void> {
  await request(`${JOBS_URL}/${jobId}/retry`, { method: 'POST' });
}
