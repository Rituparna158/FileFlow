import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { createThumbnail } from '../src/processors/image.js';
import { readPdfDetails } from '../src/processors/pdf.js';

function createImage(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: 'teal' } }).png().toBuffer();
}

test('shrinks a large image and keeps its proportions', async () => {
  const thumbnail = await createThumbnail(await createImage(1600, 800));
  const { width, height, format } = await sharp(thumbnail).metadata();
  assert.deepEqual({ width, height, format }, { width: 320, height: 160, format: 'png' });
});

test('does not enlarge a small image', async () => {
  const thumbnail = await createThumbnail(await createImage(50, 40));
  const { width, height } = await sharp(thumbnail).metadata();
  assert.deepEqual({ width, height }, { width: 50, height: 40 });
});

test('fails on a broken image', async () => {
  const image = await createImage(1600, 800);
  await assert.rejects(createThumbnail(image.subarray(0, 60)), {
    name: 'UnreadableFileError',
    message: 'The image could not be read',
  });
});

test('reads the page count and metadata of a PDF', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.addPage();
  pdf.setTitle('Annual Report');

  const details = await readPdfDetails(await pdf.save());
  assert.equal(details.pageCount, 2);
  assert.equal(details.title, 'Annual Report');
  assert.equal(details.author, null);
});

test('fails on a broken PDF', async () => {
  await assert.rejects(readPdfDetails(Buffer.from('%PDF-1.7\nthis is not a real PDF')), {
    name: 'UnreadableFileError',
    message: 'The PDF could not be read',
  });
});
