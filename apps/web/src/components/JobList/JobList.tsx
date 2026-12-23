import type { Job } from '@fileflow/shared/job';
import { JobRow } from '../JobRow/JobRow';
import styles from './JobList.module.css';

interface JobListProps {
  jobs: Job[] | undefined;
  error: string | undefined;
  onChange: () => void;
}

export function JobList({ jobs, error, onChange }: JobListProps) {
  return (
    <section aria-labelledby="recent-files">
      <h2 id="recent-files" className={styles.heading}>
        Recent files
      </h2>

      {error && (
        <p className={styles.error} role="alert">
          {error}. Trying again…
        </p>
      )}

      {!jobs && !error && (
        <div className={styles.card} role="status" aria-label="Loading files">
          <div className={styles.placeholder} />
          <div className={styles.placeholder} />
          <div className={styles.placeholder} />
        </div>
      )}

      {jobs?.length === 0 && (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No files yet</p>
          <p>Files you upload will appear here with their results.</p>
        </div>
      )}

      {jobs && jobs.length > 0 && (
        <ul className={styles.card}>
          {jobs.map((job) => (
            <JobRow key={job.jobId} job={job} onChange={onChange} />
          ))}
        </ul>
      )}
    </section>
  );
}
