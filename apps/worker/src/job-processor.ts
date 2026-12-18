import { MAX_RECEIVE_COUNT, type JobRepository, type Logger } from '@fileflow/shared';
import type { FileStore } from './file-store.js';
import { processFile } from './processors/index.js';

export class JobProcessor {
  constructor(
    private readonly jobs: Pick<JobRepository, 'changeStatus'>,
    private readonly files: Pick<FileStore, 'readUpload' | 'saveOutput'>,
    private readonly logger: Logger,
  ) {}

  /** Returns true when the message is done with, false when it should be tried again. */
  async process(jobId: string, attempt: number): Promise<boolean> {
    const log = this.logger.child({ jobId, attempt });

    try {
      const job = await this.jobs.changeStatus(jobId, 'processing');
      if (!job) {
        log.info('Skipped a job that is already finished');
        return true;
      }
      log.info('Processing started');

      const input = await this.files.readUpload(job.uploadKey);
      const output = await processFile(input, job);
      const outputKey = `outputs/${jobId}/${output.fileName}`;
      await this.files.saveOutput(outputKey, output);

      await this.jobs.changeStatus(jobId, 'completed', { outputKey });
      log.info({ outputKey }, 'Processing completed');
      return true;
    } catch (error) {
      log.error({ err: error }, 'Processing failed');
      if (attempt >= MAX_RECEIVE_COUNT) {
        await this.jobs.changeStatus(jobId, 'failed', {
          error: `Processing failed after ${attempt} attempts`,
        });
        log.error('Job marked as failed');
      }
      return false;
    }
  }
}
