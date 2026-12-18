import { LoaderCircle, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import styles from './Dropzone.module.css';

interface DropzoneProps {
  onSelect: (files: File[]) => void;
  uploadingFile: string | undefined;
  errors: string[];
}

export function Dropzone({ onSelect, uploadingFile, errors }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const isUploading = uploadingFile !== undefined;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onSelect([...(event.target.files ?? [])]);
    event.target.value = '';
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    if (!isUploading) onSelect([...event.dataTransfer.files]);
  }

  return (
    <section aria-label="Upload files">
      <div
        className={`${styles.zone} ${isDragging ? styles.dragging : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <span className={styles.icon}>
          {isUploading ? <LoaderCircle className="spin" /> : <Upload />}
        </span>
        <div className={styles.text} aria-live="polite">
          <p className={styles.title}>
            {isUploading ? `Uploading ${uploadingFile}` : 'Drop files here to upload'}
          </p>
          <p className={styles.hint}>PDF, PNG or JPG, up to 20 MB each</p>
        </div>
        <button
          type="button"
          className={styles.button}
          onClick={() => inputRef.current?.click()}
          disabled={isUploading}
        >
          Choose files
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          aria-label="Files to upload"
          onChange={handleChange}
          multiple
          hidden
        />
      </div>

      {errors.length > 0 && (
        <ul className={styles.errors} role="alert">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
