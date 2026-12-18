import { PDFDocument } from 'pdf-lib';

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
  const pdf = await PDFDocument.load(input, { updateMetadata: false });
  return {
    pageCount: pdf.getPageCount(),
    title: pdf.getTitle() ?? null,
    author: pdf.getAuthor() ?? null,
    subject: pdf.getSubject() ?? null,
    creator: pdf.getCreator() ?? null,
    createdAt: readDate(() => pdf.getCreationDate()),
    modifiedAt: readDate(() => pdf.getModificationDate()),
  };
}

// pdf-lib throws on badly formatted dates, which should not fail the whole job.
function readDate(read: () => Date | undefined): string | null {
  try {
    return read()?.toISOString() ?? null;
  } catch {
    return null;
  }
}
