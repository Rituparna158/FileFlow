import type { ContentType } from '@fileflow/shared';

const signatures: Record<ContentType, Buffer> = {
  'application/pdf': Buffer.from('%PDF-'),
  'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/jpeg': Buffer.from([0xff, 0xd8, 0xff]),
};

export const SIGNATURE_BYTES = 8;

export function hasValidSignature(firstBytes: Uint8Array, contentType: ContentType): boolean {
  const signature = signatures[contentType];
  return signature.equals(firstBytes.subarray(0, signature.length));
}
