import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { copyMissing } from '../common/file-store/file-store.js';
import { filesOf, RETENTION_DAYS, type BackupConfig } from './config.js';
import { checkDump, writeDump } from './dump.js';

const FILE_NAME = /^ams-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})Z\.gz$/;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Any fixed number: two backups at the same time share it, and the second one stops. */
const LOCK_ID = 7_205_001;

const fileNameFor = (date: Date) =>
  `ams-${date.toISOString().slice(0, 19).replaceAll(':', '-')}Z.gz`;

export async function connect(connectionString: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

/** Makes one backup of all companies and their files. Returns the path, or null when one is running. */
export async function runBackup(config: BackupConfig): Promise<string | null> {
  const log = await connect(config.databaseUrl);
  const reader = await connect(config.databaseUrl);
  try {
    const { rows } = await log.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK_ID]);
    if (!rows[0].ok) return null;
    // We hold the lock, so whatever still says RUNNING was interrupted.
    await log.query(
      `UPDATE backup_logs SET status = 'FAILED', finished_at = now(), error_message = 'Interrupted'
       WHERE status = 'RUNNING'`,
    );
    const { rows: created } = await log.query(
      `INSERT INTO backup_logs (id, status) VALUES (gen_random_uuid(), 'RUNNING') RETURNING id`,
    );
    const id: string = created[0].id;
    try {
      const file = await writeBackup(reader, config);
      const { size } = await stat(file);
      await log.query(
        `UPDATE backup_logs SET status = 'SUCCESS', finished_at = now(), file_key = $2, size_bytes = $3
         WHERE id = $1`,
        [id, path.basename(file), size],
      );
      await removeOldBackups(config);
      return file;
    } catch (error) {
      await log.query(
        `UPDATE backup_logs SET status = 'FAILED', finished_at = now(), error_message = $2 WHERE id = $1`,
        [id, String(error instanceof Error ? error.message : error).slice(0, 500)],
      );
      throw error;
    }
  } finally {
    await reader.end();
    await log.end();
  }
}

async function writeBackup(client: pg.Client, config: BackupConfig): Promise<string> {
  await mkdir(config.backupDir, { recursive: true });
  const file = path.join(config.backupDir, fileNameFor(new Date()));
  const partial = `${file}.partial`;
  try {
    await writeDump(client, partial);
    await checkDump(partial);
    await rename(partial, file);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
  await config.offsite?.saveFile(path.basename(file), file);
  await copyMissing(config.storage, filesOf(config));
  return file;
}

/** Names of the backups in the folder and away from the server, the oldest first. */
export async function listBackups({ backupDir, offsite }: BackupConfig) {
  // The names sort by time.
  const pick = (names: string[]) => names.filter((name) => FILE_NAME.test(name)).sort();
  const local = await readdir(backupDir).catch(() => []);
  return { local: pick(local), offsite: offsite ? pick(await offsite.list('ams-')) : [] };
}

async function removeOldBackups(config: BackupConfig): Promise<void> {
  const limit = fileNameFor(new Date(Date.now() - RETENTION_DAYS * DAY_MS));
  const { local, offsite } = await listBackups(config);
  for (const name of local) if (name < limit) await rm(path.join(config.backupDir, name));
  for (const name of offsite) if (name < limit) await config.offsite!.remove(name);
}

/** For a problem outside the backup itself. The Platform Admin sees it in the same list. */
export async function logFailure(config: BackupConfig, message: string): Promise<void> {
  const client = await connect(config.databaseUrl);
  try {
    await client.query(
      `INSERT INTO backup_logs (id, status, finished_at, error_message)
       VALUES (gen_random_uuid(), 'FAILED', now(), $1)`,
      [message.slice(0, 500)],
    );
  } finally {
    await client.end();
  }
}

/** True when the last good backup is almost a day old. */
export async function isBackupDue(config: BackupConfig): Promise<boolean> {
  const client = await connect(config.databaseUrl);
  try {
    const { rows } = await client.query(
      `SELECT 1 FROM backup_logs WHERE status = 'SUCCESS' AND started_at > now() - interval '23 hours 30 minutes' LIMIT 1`,
    );
    return rows.length === 0;
  } finally {
    await client.end();
  }
}
