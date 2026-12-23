import styles from './App.module.css';
import { AppHeader } from './components/AppHeader/AppHeader';
import { Dropzone } from './components/Dropzone/Dropzone';
import { JobList } from './components/JobList/JobList';
import { useJobs } from './hooks/useJobs';
import { useUpload } from './hooks/useUpload';

export function App() {
  const { jobs, error, refresh } = useJobs();
  const { upload, uploadingFile, uploadErrors } = useUpload(refresh);

  return (
    <>
      <AppHeader />
      <main className={styles.main}>
        <div className={styles.intro}>
          <h1>Process your files</h1>
          <p>Turn images into thumbnails and read the details of any PDF.</p>
        </div>
        <Dropzone onSelect={upload} uploadingFile={uploadingFile} errors={uploadErrors} />
        <JobList jobs={jobs} error={error} onChange={refresh} />
      </main>
    </>
  );
}
