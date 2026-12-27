import type { DOCUMENT_MIME_TYPES } from '@ams/shared';

type MimeType = (typeof DOCUMENT_MIME_TYPES)[number];

export const FILE_EXTENSIONS: Record<MimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Reads the type from the first bytes. The name and type a browser sends can be anything. */
export function detectFileType(content: Buffer): MimeType | null {
  const text = (start: number, end: number) => content.toString('latin1', start, end);
  if (content.length < 12) return null;
  if (content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) return 'image/jpeg';
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}
