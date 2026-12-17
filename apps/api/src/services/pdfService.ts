import fs from 'fs/promises';
import { PDFDocument } from 'pdf-lib';

export interface PdfInspectionResult {
  valid: boolean;
  pageCount: number;
  error?: string;
}

/**
 * Validates that a file has a %PDF- header and can be parsed by pdf-lib.
 */
export async function inspectPdfFile(filePath: string): Promise<PdfInspectionResult> {
  try {
    const buffer = await fs.readFile(filePath);
    if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return {
        valid: false,
        pageCount: 0,
        error: 'Invalid PDF file signature. Please upload a genuine PDF document.',
      };
    }

    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      return { valid: false, pageCount: 0, error: 'PDF has zero pages.' };
    }

    return { valid: true, pageCount };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to read PDF.';
    if (message.toLowerCase().includes('encrypted')) {
      return {
        valid: false,
        pageCount: 0,
        error: 'Password-protected or encrypted PDFs are not supported.',
      };
    }
    return {
      valid: false,
      pageCount: 0,
      error: 'The uploaded PDF appears corrupted or unreadable.',
    };
  }
}

export async function safeDeleteFile(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore if already deleted
  }
}
