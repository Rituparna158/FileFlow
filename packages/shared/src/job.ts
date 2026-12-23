export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_RECEIVE_COUNT = 3;

export const jobStatuses = ['pending', 'processing', 'completed', 'failed'] as const;
export type JobStatus = (typeof jobStatuses)[number];

export const contentTypes = ['application/pdf', 'image/png', 'image/jpeg'] as const;
export type ContentType = (typeof contentTypes)[number];

export interface Job {
  jobId: string;
  fileName: string;
  contentType: ContentType;
  status: JobStatus;
  uploadKey: string;
  outputKey?: string;
  error?: string;
  /** The file itself is not acceptable, so retrying cannot help. */
  rejected?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JobMessage {
  jobId: string;
  uploadKey: string;
}

const contentTypeByExtension: Record<string, ContentType> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

export function getContentType(fileName: string): ContentType | undefined {
  const extension = fileName.toLowerCase().split('.').at(-1) ?? '';
  return contentTypeByExtension[extension];
}

export function buildUploadKey(jobId: string, fileName: string): string {
  return `uploads/${jobId}/${fileName}`;
}

export function getJobIdFromUploadKey(key: string): string | undefined {
  return /^uploads\/([^/]+)\/[^/]+$/.exec(key)?.[1];
}
