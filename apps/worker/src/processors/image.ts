import sharp from 'sharp';
import { UnreadableFileError } from './unreadable-file-error.js';

const THUMBNAIL_SIZE = 320;

export async function createThumbnail(input: Uint8Array): Promise<Uint8Array> {
  try {
    return await sharp(input, { autoOrient: true })
      .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
      .toBuffer();
  } catch (error) {
    throw new UnreadableFileError('The image could not be read', { cause: error });
  }
}
