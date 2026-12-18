import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MAX_UPLOAD_BYTES } from '@fileflow/shared/job';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';

const folder = new URL('../../../samples/', import.meta.url);

function createPicture(label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">
    <rect width="1600" height="1000" fill="#0f766e"/>
    <circle cx="1250" cy="300" r="150" fill="#fbbf24"/>
    <path d="M0 1000 L500 400 L900 800 L1150 600 L1600 1000 Z" fill="#134e4a"/>
    <text x="80" y="180" font-size="120" font-family="sans-serif" fill="white">${label}</text>
  </svg>`;
  return sharp(Buffer.from(svg));
}

async function createReport() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const number of [1, 2, 3]) {
    pdf.addPage().drawText(`Annual Report, page ${number}`, { x: 60, y: 700, size: 24, font });
  }
  pdf.setTitle('Annual Report');
  pdf.setAuthor('FileFlow');
  return pdf.save();
}

const png = await createPicture('photo.png').png().toBuffer();

const samples: Record<string, Uint8Array> = {
  'photo.png': png,
  'photo.jpg': await createPicture('photo.jpg').jpeg().toBuffer(),
  'report.pdf': await createReport(),
  'broken.png': png.subarray(0, 60),
  'broken.pdf': Buffer.from('%PDF-1.7\nthis is not a real PDF'),
  'fake.png': Buffer.from('This is a text file renamed to .png'),
  'empty.pdf': Buffer.alloc(0),
  'too-large.png': Buffer.concat([png, Buffer.alloc(MAX_UPLOAD_BYTES)]),
};

await mkdir(folder, { recursive: true });
for (const [name, content] of Object.entries(samples)) {
  await writeFile(new URL(name, folder), content);
}
console.log(`Created ${Object.keys(samples).length} files in ${fileURLToPath(folder)}`);
