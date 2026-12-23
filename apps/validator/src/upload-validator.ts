import {
  getJobIdFromUploadKey,
  MAX_UPLOAD_BYTES,
  type Job,
  type JobQueue,
  type JobRepository,
  type Logger,
} from '@fileflow/shared';
import { hasValidSignature, SIGNATURE_BYTES } from './file-signature.js';
import type { UploadReader } from './upload-reader.js';

export class UploadValidator {
  constructor(
    private readonly jobs: Pick<JobRepository, 'findById' | 'changeStatus'>,
    private readonly uploads: Pick<UploadReader, 'readFirstBytes'>,
    private readonly queue: Pick<JobQueue, 'send'>,
    private readonly logger: Logger,
  ) {}

  async validate(uploadKey: string, size: number): Promise<void> {
    const jobId = getJobIdFromUploadKey(uploadKey);
    const log = this.logger.child({ jobId });

    const job = jobId ? await this.jobs.findById(jobId) : undefined;
    if (!job) {
      log.warn({ uploadKey }, 'Ignored an upload without a job');
      return;
    }
    if (job.status !== 'pending') {
      log.info({ status: job.status }, 'Ignored a repeated upload event');
      return;
    }

    const problem = await this.findProblem(job, size);
    if (problem) {
      await this.jobs.changeStatus(job.jobId, 'failed', { error: problem, rejected: true });
      log.warn({ problem }, 'Upload rejected');
      return;
    }

    await this.queue.send({ jobId: job.jobId, uploadKey });
    log.info('Upload accepted and queued');
  }

  private async findProblem(job: Job, size: number): Promise<string | undefined> {
    if (size === 0) return 'The file is empty';
    if (size > MAX_UPLOAD_BYTES) return 'The file is larger than 20 MB';

    const firstBytes = await this.uploads.readFirstBytes(job.uploadKey, SIGNATURE_BYTES);
    if (!hasValidSignature(firstBytes, job.contentType)) {
      return 'The file content does not match its type';
    }
    return undefined;
  }
}
