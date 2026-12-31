import type { DocumentInfo } from '@hustings/core';
import { extractText, getDocumentProxy, getMeta } from 'unpdf';
import { renderCsv } from './csv.ts';
import { ResearchError } from './errors.ts';
import { asDate, readHtml, tidy } from './html.ts';

export type DocumentKind = DocumentInfo['kind'];
export interface ParsedDocument {
  kind: DocumentKind;
  text: string;
}
export interface ReadDocument extends ParsedDocument {
  title: string;
  published: string | null;
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENT_CHARACTERS = 1_000_000;
const MAX_PDF_PAGES = 500;

const EXTENSIONS: Record<string, DocumentKind> = {
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
  text: 'text',
  log: 'text',
  csv: 'csv',
  tsv: 'csv',
  json: 'json',
  pdf: 'pdf',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
};

export function kindFromName(name: string): DocumentKind | null {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]?.toLowerCase();
  return (extension && EXTENSIONS[extension]) || null;
}

/** Reads a file the user added. The kind comes from the file extension. */
export async function parseDocument(name: string, bytes: Uint8Array): Promise<ParsedDocument> {
  const kind = kindFromName(name);
  if (!kind)
    throw new ResearchError(
      'unsupported-type',
      'This file type is not supported. Use Markdown, text, CSV, JSON, HTML or PDF.',
    );
  const { text } = await readDocument(kind, bytes);
  return { kind, text };
}

export async function readDocument(
  kind: DocumentKind,
  bytes: Uint8Array,
  charset: string | null = null,
): Promise<ReadDocument> {
  if (bytes.byteLength > MAX_DOCUMENT_BYTES)
    throw new ResearchError(
      'too-large',
      `The file is larger than ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB.`,
    );
  if (bytes.byteLength === 0) throw new ResearchError('empty', 'The file is empty.');
  const read =
    kind === 'pdf' ? await readPdf(bytes) : readText(kind, decodeBytes(bytes, kind, charset));
  if (!read.text)
    throw new ResearchError(
      'empty',
      kind === 'pdf'
        ? 'No text was found in this PDF. It may be a scan; run it through OCR first.'
        : kind === 'html'
          ? 'The page has no readable text. It may need JavaScript, which this app does not run.'
          : 'The file has no text in it.',
    );
  if (read.text.length > MAX_DOCUMENT_CHARACTERS)
    read.text = `${read.text.slice(0, MAX_DOCUMENT_CHARACTERS)}\n\n[Cut off: only the first ${MAX_DOCUMENT_CHARACTERS.toLocaleString('en-US')} characters were read.]`;
  return { kind, ...read };
}

function readText(kind: Exclude<DocumentKind, 'pdf'>, raw: string): Omit<ReadDocument, 'kind'> {
  switch (kind) {
    case 'html':
      return readHtml(raw);
    case 'csv':
      return { text: renderCsv(raw), title: '', published: null };
    case 'json':
      try {
        return { text: JSON.stringify(JSON.parse(raw), null, 2), title: '', published: null };
      } catch {
        throw new ResearchError('parse', 'This is not valid JSON.');
      }
    case 'markdown':
    case 'text': {
      const text = raw
        .replace(/\r\n?/g, '\n')
        .replace(/[^\S\n]+$/gm, '')
        .trim();
      const heading =
        kind === 'markdown' ? /^#[ \t]+(.{1,300})$/m.exec(text)?.[1]?.trim() : undefined;
      return { text, title: heading ?? '', published: null };
    }
  }
}

async function readPdf(bytes: Uint8Array): Promise<Omit<ReadDocument, 'kind'>> {
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-'))
    throw new ResearchError('parse', 'This is not a PDF, although it is named or served as one.');
  try {
    // The parser takes ownership of the buffer, so give it a copy.
    const pdf = await getDocumentProxy(bytes.slice(), { verbosity: 0 });
    try {
      if (pdf.numPages > MAX_PDF_PAGES)
        throw new ResearchError(
          'too-large',
          `The PDF has ${pdf.numPages} pages; the limit is ${MAX_PDF_PAGES}.`,
        );
      const { text } = await extractText(pdf, { mergePages: false });
      const { info } = await getMeta(pdf);
      const created = /^D:(\d{4})(\d{2})(\d{2})/.exec(String(info.CreationDate ?? ''));
      return {
        text: tidy(text.join('\n\n')),
        title: typeof info.Title === 'string' ? info.Title.trim().slice(0, 300) : '',
        published: created ? asDate(`${created[1]}-${created[2]}-${created[3]}`) : null,
      };
    } finally {
      await pdf.loadingTask.destroy();
    }
  } catch (error) {
    if (error instanceof ResearchError) throw error;
    const name = error instanceof Error ? error.name : '';
    throw new ResearchError(
      'parse',
      name === 'PasswordException'
        ? 'This PDF is password-protected.'
        : 'This PDF could not be read. It may be damaged.',
    );
  }
}

function decodeBytes(bytes: Uint8Array, kind: DocumentKind, charset: string | null): string {
  const bom =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : null;
  let declared = bom ?? charset;
  if (!declared && kind === 'html')
    declared =
      /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(
        new TextDecoder('latin1').decode(bytes.subarray(0, 2048)),
      )?.[1] ?? null;
  let text: string;
  try {
    text = new TextDecoder(declared ?? 'utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Unknown label, or bytes that do not fit it: older Western files are usually windows-1252.
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  const controls =
    // eslint-disable-next-line no-control-regex
    text.slice(0, 200_000).match(/[\u0000-\u0008\u000b\u000e-\u001f\ufffd]/g)?.length ?? 0;
  if (text.includes('\u0000') || controls > Math.min(text.length, 200_000) / 200)
    throw new ResearchError('unsupported-type', 'This looks like a binary file, not text.');
  return text;
}
