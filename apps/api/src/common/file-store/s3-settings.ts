import { z } from 'zod';
import { DiskStore } from './disk-store.js';
import type { FileStore } from './file-store.js';
import { S3Store, type S3Settings } from './s3-store.js';

/** Reads STORAGE_S3_… or BACKUP_S3_… . All of them empty means that S3 is not used. */
export function readS3Settings(
  name: 'STORAGE_S3' | 'BACKUP_S3',
  source: NodeJS.ProcessEnv = process.env,
): S3Settings | null {
  const value = (key: string) => source[`${name}_${key}`]?.trim() || undefined;
  const settings = {
    endpoint: value('ENDPOINT'),
    bucket: value('BUCKET'),
    keyId: value('KEY_ID'),
    secret: value('SECRET'),
  };
  if (Object.values(settings).every((item) => !item)) return null;
  const parsed = z
    .object({
      endpoint: z.url(),
      bucket: z.string(),
      keyId: z.string(),
      secret: z.string(),
      region: z.string(),
    })
    .safeParse({ ...settings, region: value('REGION') ?? 'auto' });
  if (!parsed.success) {
    throw new Error(`Wrong or missing ${name}_ settings:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export const createStore = (s3: S3Settings | null, folder: string): FileStore =>
  s3 ? new S3Store(s3) : new DiskStore(folder);
