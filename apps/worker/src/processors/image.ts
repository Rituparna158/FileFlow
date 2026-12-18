import sharp from 'sharp';

const THUMBNAIL_SIZE = 320;

export function createThumbnail(input: Uint8Array): Promise<Uint8Array> {
  return sharp(input, { autoOrient: true })
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
    .toBuffer();
}
