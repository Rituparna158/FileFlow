import type { Job } from '@fileflow/shared/job';
import { useCallback, useEffect, useState } from 'react';
import { fetchJobs } from '../api/jobs';
import { getErrorMessage } from '../utils/errors';

const REFRESH_INTERVAL_MS = 2000;

export function useJobs() {
  const [jobs, setJobs] = useState<Job[]>();
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      setJobs(await fetchJobs());
      setError(undefined);
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { jobs, error, refresh };
}
