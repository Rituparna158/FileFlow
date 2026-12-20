import { PDFDocument } from 'pdf-lib';
import { UnreadableFileError } from './unreadable-file-error.js';

export interface PdfDetails {
  pageCount: number;
  title: string | null;
  author: string | null;
  subject: string | null;
  creator: string | null;
  createdAt: string | null;
  modifiedAt: string | null;
}

export async function readPdfDetails(input: Uint8Array): Promise<PdfDetails> {
  const { pdf, pageCount } = await openPdf(input);
  return {
    pageCount,
    title: pdf.getTitle() ?? null,
    author: pdf.getAuthor() ?? null,
    subject: pdf.getSubject() ?? null,
    creator: pdf.getCreator() ?? null,
    createdAt: readDate(() => pdf.getCreationDate()),
    modifiedAt: readDate(() => pdf.getModificationDate()),
  };
}

// A damaged PDF can load and then fail only when its pages are counted.
async function openPdf(input: Uint8Array): Promise<{ pdf: PDFDocument; pageCount: number }> {
  try {
    const pdf = await PDFDocument.load(input, { updateMetadata: false });
    return { pdf, pageCount: pdf.getPageCount() };
  } catch (error) {
    throw new UnreadableFileError('The PDF could not be read', { cause: error });
  }
}

// pdf-lib throws on badly formatted dates, which should not fail the whole job.
function readDate(read: () => Date | undefined): string | null {
  try {
    return read()?.toISOString() ?? null;
  } catch {
    return null;
  }
}
