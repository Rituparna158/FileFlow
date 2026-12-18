import { getContentType, MAX_UPLOAD_BYTES } from '@fileflow/shared/job';
import { useState } from 'react';
import { uploadFile } from '../api/jobs';
import { getErrorMessage } from '../utils/errors';

async function checkAndUpload(file: File): Promise<void> {
  const contentType = getContentType(file.name);
  if (!contentType) throw new Error('Only PDF, PNG and JPG files are supported');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('The file is larger than 20 MB');
  await uploadFile(file, contentType);
}

export function useUpload(onUploaded: () => void) {
  const [uploadingFile, setUploadingFile] = useState<string>();
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  async function upload(files: File[]) {
    const errors: string[] = [];
    setUploadErrors([]);

    for (const file of files) {
      setUploadingFile(file.name);
      try {
        await checkAndUpload(file);
      } catch (cause) {
        errors.push(`${file.name}: ${getErrorMessage(cause)}`);
      }
      onUploaded();
    }

    setUploadingFile(undefined);
    setUploadErrors(errors);
  }

  return { upload, uploadingFile, uploadErrors };
}
