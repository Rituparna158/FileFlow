import { randomUUID } from 'node:crypto';
import {
  buildUploadKey,
  getContentType,
  type ContentType,
  type Job,
  type JobQueue,
  type JobRepository,
} from '@fileflow/shared';
import { BadRequestError, ConflictError, NotFoundError } from '../errors.js';
import type { FileStorage } from './file-storage.js';

const RECENT_JOBS_LIMIT = 50;

export class JobService {
  constructor(
    private readonly jobs: Pick<JobRepository, 'create' | 'findById' | 'listRecent' | 'changeStatus'>,
    private readonly storage: Pick<FileStorage, 'createUploadUrl' | 'createDownloadUrl'>,
    private readonly queue: Pick<JobQueue, 'send'>,
  ) {}

    async createJob(fileName: string, contentType: ContentType) {
    if (getContentType(fileName) !== contentType) {
      throw new BadRequestError('File extension does not match its content type');
    }

      const jobId = randomUUID();
    const now = new Date().toISOString();
    const job: Job = {
      jobId,
      fileName,
      contentType,
      status: 'pending',
      uploadKey: buildUploadKey(jobId, fileName),
      createdAt: now,
      updatedAt: now,
    };

    const uploadUrl = await this.storage.createUploadUrl(job.uploadKey, contentType);
    await this.jobs.create(job);
    return { job, uploadUrl };
  }

  listJobs(): Promise<Job[]> {
    return this.jobs.listRecent(RECENT_JOBS_LIMIT);
  }

  async getJob(jobId: string): Promise<Job> {
    const job = await this.jobs.findById(jobId);
    if (!job) throw new NotFoundError('Job not found');
    return job;
  }

  async getDownloadUrl(jobId: string): Promise<string> {
    const job = await this.getJob(jobId);
    if (job.status !== 'completed' || !job.outputKey) {
      throw new ConflictError('Job is not completed yet');
    }
    return this.storage.createDownloadUrl(job.outputKey);
  }

  async retryJob(jobId: string): Promise<Job> {
    const { uploadKey, rejected } = await this.getJob(jobId);
    if (rejected) throw new ConflictError('This file was rejected. Upload a valid file instead');

    const job = await this.jobs.changeStatus(jobId, 'pending');
    if (!job) throw new ConflictError('Only failed jobs can be retried');

    try {
      await this.queue.send({ jobId, uploadKey });
    } catch (cause) {
      await this.jobs.changeStatus(jobId, 'failed', { error: 'Could not queue the retry' });
      throw cause;
    }
    return job;
  }
}
