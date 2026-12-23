import type { Job } from '@fileflow/shared';
import { createThumbnail } from './image.js';
import { readPdfDetails } from './pdf.js';

export interface ProcessedFile {
  fileName: string;
  contentType: string;
  body: Uint8Array;
}

export async function processFile(input: Uint8Array, job: Job): Promise<ProcessedFile> {
  switch (job.contentType) {
    case 'application/pdf': {
      const details = { fileName: job.fileName, ...(await readPdfDetails(input)) };
      return {
        fileName: 'metadata.json',
        contentType: 'application/json',
        body: Buffer.from(JSON.stringify(details, null, 2)),
      };
    }
    case 'image/png':
      return {
        fileName: 'thumbnail.png',
        contentType: job.contentType,
        body: await createThumbnail(input),
      };
    case 'image/jpeg':
      return {
        fileName: 'thumbnail.jpg',
        contentType: job.contentType,
        body: await createThumbnail(input),
      };
  }
}
