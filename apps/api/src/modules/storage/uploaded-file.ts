import { UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

/** The part of a multer file this project uses. */
export interface UploadedDocument {
  buffer: Buffer;
  originalname: string;
}

/** Multer reads names as latin1, which breaks Bangla. Also drops folders and control characters. */
export const readFileName = ({ originalname }: UploadedDocument): string =>
  Buffer.from(originalname, 'latin1')
    .toString('utf8')
    .replace(/^.*[\\/]/, '')
    .replace(/[\p{Cc}"]/gu, '')
    .slice(-150) || 'file';

/** One file in the form field "file". */
export const AcceptFile = (fileSize: number) =>
  UseInterceptors(FileInterceptor('file', { limits: { fileSize, files: 1 } }));
