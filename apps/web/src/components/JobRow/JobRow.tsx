import type { Job } from '@fileflow/shared/job';
import { Download, FileText, Image, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { fetchDownloadUrl, retryJob } from '../../api/jobs';
import { getErrorMessage } from '../../utils/errors';
import { formatRelativeTime } from '../../utils/time';
import { StatusBadge } from '../StatusBadge/StatusBadge';
import styles from './JobRow.module.css';

interface JobRowProps {
  job: Job;
  onChange: () => void;
}

export function JobRow({ job, onChange }: JobRowProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setActionError(undefined);
    try {
      await action();
    } catch (cause) {
      setActionError(getErrorMessage(cause));
    } finally {
      setIsBusy(false);
      onChange();
    }
  }

  const download = () =>
    run(async () => window.location.assign(await fetchDownloadUrl(job.jobId)));
  const retry = () => run(() => retryJob(job.jobId));

  const FileIcon = job.contentType === 'application/pdf' ? FileText : Image;
  const message = actionError ?? job.error;

  return (
    <li className={styles.row}>
      <span className={styles.icon}>
        <FileIcon size={20} />
      </span>

      <div className={styles.details}>
        <p className={styles.name}>{job.fileName}</p>
        {message && <p className={styles.error}>{message}</p>}
        <time
          className={styles.time}
          dateTime={job.createdAt}
          title={new Date(job.createdAt).toLocaleString()}
        >
          {formatRelativeTime(job.createdAt)}
        </time>
      </div>

      <div className={styles.status}>
        <StatusBadge status={job.status} />
      </div>

      <div className={styles.action}>
        {job.status === 'completed' && (
          <button
            type="button"
            className={styles.button}
            onClick={download}
            disabled={isBusy}
            aria-label={`Download result for ${job.fileName}`}
          >
            <Download size={16} /> Download
          </button>
        )}
        {job.status === 'failed' && !job.rejected && (
          <button
            type="button"
            className={styles.button}
            onClick={retry}
            disabled={isBusy}
            aria-label={`Retry ${job.fileName}`}
          >
            <RotateCw size={16} /> Retry
          </button>
        )}
      </div>
    </li>
  );
}
