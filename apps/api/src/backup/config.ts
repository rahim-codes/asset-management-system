import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';
import { DiskStore } from '../common/file-store/disk-store.js';
import { within, type FileStore } from '../common/file-store/file-store.js';
import { createStore, readS3Settings } from '../common/file-store/s3-settings.js';
import { S3Store } from '../common/file-store/s3-store.js';

const parsed = z
  .object({
    /** Must be the owner of the tables: Row Level Security hides every row from the API role. */
    DATABASE_ADMIN_URL: z.url(),
    BACKUP_DIR: z.string().min(1).default('../../.data/backups'),
    STORAGE_DIR: z.string().min(1).default('storage'),
  })
  .safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Wrong or missing environment settings:\n${z.prettifyError(parsed.error)}`);
}

export interface BackupConfig {
  databaseUrl: string;
  backupDir: string;
  /** Where the running system keeps photos and invoices. */
  storage: FileStore;
  /** A second place away from this server. Null: only the folder. */
  offsite: FileStore | null;
}

const offsite = readS3Settings('BACKUP_S3');

export const config: BackupConfig = {
  databaseUrl: parsed.data.DATABASE_ADMIN_URL,
  backupDir: path.resolve(parsed.data.BACKUP_DIR),
  storage: createStore(readS3Settings('STORAGE_S3'), parsed.data.STORAGE_DIR),
  offsite: offsite && new S3Store(offsite),
};

/** The copies of photos and invoices that belong to the backups. */
export const filesOf = ({ backupDir, offsite }: BackupConfig): FileStore =>
  offsite ? within(offsite, 'files/') : new DiskStore(path.join(backupDir, 'files'));

export const RETENTION_DAYS = 30;
