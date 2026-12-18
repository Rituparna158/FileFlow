import type { JobStatus } from '@fileflow/shared/job';
import { CircleAlert, CircleCheck, Clock, LoaderCircle, type LucideIcon } from 'lucide-react';
import styles from './StatusBadge.module.css';

const badges: Record<JobStatus, { label: string; Icon: LucideIcon }> = {
  pending: { label: 'Pending', Icon: Clock },
  processing: { label: 'Processing', Icon: LoaderCircle },
  completed: { label: 'Completed', Icon: CircleCheck },
  failed: { label: 'Failed', Icon: CircleAlert },
};

export function StatusBadge({ status }: { status: JobStatus }) {
  const { label, Icon } = badges[status];
  return (
    <span className={`${styles.badge} ${styles[status]}`}>
      <Icon size={16} className={status === 'processing' ? 'spin' : undefined} />
      {label}
    </span>
  );
}
