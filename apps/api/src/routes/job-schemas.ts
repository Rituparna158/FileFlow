import { contentTypes } from '@fileflow/shared';
import { z } from 'zod';

export const createJobSchema = z.object(
  {
    fileName: z
      .string('File name is required')
      .min(1, 'File name is required')
      .max(200, 'File name is too long')
      .regex(/^[^/\\\x00-\x1f]+$/, 'File name contains invalid characters'),
    contentType: z.enum(contentTypes, 'Only PDF, PNG and JPG files are supported'),
  },
  'A JSON body is required',
);

export const jobIdSchema = z.uuid('Invalid job ID');
