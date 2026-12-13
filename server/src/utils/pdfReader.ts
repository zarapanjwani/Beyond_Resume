import { getDocumentProxy, extractText } from 'unpdf';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export const MAX_PDF_PAGES = 10;

export type PdfContent = { text: string; pages: number };

const invalid = (message: string) => new AppError('FILE_INVALID', message);

/**
 * Validates and reads a PDF (PRD 11.1): size, magic bytes, encryption, page count.
 * Returns the extracted text. Never executes anything inside the file.
 */
export async function readPdf(buffer: Buffer): Promise<PdfContent> {
  const maxBytes = env.MAX_PDF_MB * 1024 * 1024;
  if (buffer.length === 0) throw invalid('This file is empty.');
  if (buffer.length > maxBytes) throw invalid(`This file is too large. The limit is ${env.MAX_PDF_MB} MB.`);
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw invalid('Please upload a PDF file.');

  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer));
  } catch (err) {
    const name = (err as { name?: string }).name ?? '';
    if (name === 'PasswordException') throw invalid('This PDF is password protected. Please upload an unlocked PDF.');
    throw invalid('This PDF is damaged and could not be read.');
  }

  try {
    if (pdf.numPages === 0) throw invalid('This PDF has no pages.');
    if (pdf.numPages > MAX_PDF_PAGES) throw invalid(`This PDF has too many pages. The limit is ${MAX_PDF_PAGES}.`);
    const { text } = await extractText(pdf, { mergePages: true });
    return { text: Array.isArray(text) ? text.join('\n') : text, pages: pdf.numPages };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw invalid('This PDF is damaged and could not be read.');
  }
}

export const SCANNED_PDF_MESSAGE = 'This PDF looks like an image. Please upload a text-based PDF.';
export const MIN_TEXT_CHARS = 100;
