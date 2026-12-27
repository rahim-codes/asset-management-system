import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BackupOverview } from '@ams/shared';
import type pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connect, isBackupDue, listBackups, runBackup } from '../src/backup/backup.js';
import { checkDump } from '../src/backup/dump.js';
import { checkNewestBackup, findBackup, restoreBackup } from '../src/backup/restore.js';
import { DiskStore } from '../src/common/file-store/disk-store.js';
import { S3Store } from '../src/common/file-store/s3-store.js';
import { startS3Server } from './fake-servers.js';
import { startApp, type TestApp } from './helpers.js';

const RESTORED = 'ams_test_restored';

let test: TestApp;
let folder: string;
let storageDir: string;
let config: Parameters<typeof runBackup>[0];
let source: pg.Client;

const dropRestored = () => source.query(`DROP DATABASE IF EXISTS ${RESTORED}`);

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'ams-backup-'));
  storageDir = path.join(folder, 'storage');
  config = {
    databaseUrl: process.env.DATABASE_ADMIN_URL!,
    backupDir: path.join(folder, 'backups'),
    storage: new DiskStore(storageDir),
    offsite: null,
  };
  source = await connect(config.databaseUrl);
  await dropRestored();
  test = await startApp();
  const { id } = await test.createCompany('BACKUP', ['SUPER_ADMIN']);
  // Values that would break a careless format.
  await test.db.forCompany(id, (tx) =>
    tx.supplier.create({
      data: { companyId: id, name: 'Line\nbreak \\. \t "ঢাকা" \u2028', address: '\\N' },
    }),
  );
  await test.createCompany('BKPLATFORM', ['PLATFORM_ADMIN'], true);
});
afterAll(async () => {
  await dropRestored();
  await source.end();
  await test.app.close();
  await rm(folder, { recursive: true, force: true });
});

it('makes a backup that brings everything back into a new database', async () => {
  const platform = await test.signIn('BKPLATFORM', 'PLATFORM_ADMIN');
  const overview = async () =>
    (await platform.get('/api/platform/backups').expect(200)).body as BackupOverview;
  expect((await overview()).isLate).toBe(true);
  expect(await isBackupDue(config)).toBe(true);

  await mkdir(storageDir, { recursive: true });
  await writeFile(path.join(storageDir, 'photo.jpg'), 'picture');
  const file = (await runBackup(config))!;
  expect(await isBackupDue(config)).toBe(false);
  expect(await overview()).toMatchObject({ isLate: false, items: [{ status: 'SUCCESS' }] });

  await rm(storageDir, { recursive: true });
  await restoreBackup(config, file, RESTORED);
  expect(await readFile(path.join(storageDir, 'photo.jpg'), 'utf8')).toBe('picture');

  const url = new URL(config.databaseUrl);
  url.pathname = `/${RESTORED}`;
  const restored = await connect(url.href);
  try {
    const { tables } = await checkDump(file);
    expect(tables.length).toBeGreaterThan(20);
    for (const { copy, rows } of tables) {
      const table = /^COPY ("\w+")/.exec(copy)![1]!;
      const digest = `SELECT count(*)::int AS rows, md5(string_agg(t::text, '|' ORDER BY t::text)) AS sum FROM ${table} t`;
      const [before, after] = [await source.query(digest), await restored.query(digest)];
      expect(after.rows[0].rows, table).toBe(rows);
      // Sign-ins and logs of this test itself come after the backup.
      if (!/refresh_tokens|audit_logs/.test(table))
        expect(after.rows[0], table).toEqual(before.rows[0]);
    }
    // The rules of the database are back too.
    await expect(restored.query(`UPDATE users SET email = NULL, phone = NULL`)).rejects.toThrow();
  } finally {
    await restored.end();
  }
  await expect(restoreBackup(config, file, RESTORED)).rejects.toThrow(/already exists/);
}, 90_000);

it('writes down a failure, and leaves no half file', async () => {
  const blocked = path.join(folder, 'blocked');
  await writeFile(blocked, 'a file where the folder should be');
  await expect(runBackup({ ...config, backupDir: blocked })).rejects.toThrow();
  const { rows } = await source.query(
    'SELECT status, error_message FROM backup_logs ORDER BY started_at DESC LIMIT 1',
  );
  expect(rows[0]).toMatchObject({ status: 'FAILED', error_message: expect.any(String) });
  expect((await readdir(config.backupDir)).some((name) => name.endsWith('.partial'))).toBe(false);
});

it('notices a broken file', async () => {
  const [name] = (await readdir(config.backupDir)).filter((item) => item.endsWith('.gz'));
  const content = await readFile(path.join(config.backupDir, name!));
  const broken = path.join(folder, 'broken.gz');
  await writeFile(broken, content.subarray(0, content.length - 200));
  await expect(checkDump(broken)).rejects.toThrow();
});

it('keeps a second copy in S3 that is enough to restore everything', async () => {
  const s3 = await startS3Server(48_600, 'backup');
  const settings = { endpoint: 'http://127.0.0.1:48600', bucket: 'backup', region: 'auto' };
  const offsite = new S3Store({ ...settings, keyId: 'key', secret: 'secret' });
  const withS3 = { ...config, backupDir: path.join(folder, 'with-s3'), offsite };
  try {
    await new DiskStore(storageDir).save('company/ছবি 1.jpg', Buffer.from('second'));
    const old = 'ams-2020-01-01T00-00-00Z.gz';
    s3.files.set(old, Buffer.from('old'));
    const name = path.basename((await runBackup(withS3))!);
    expect([...s3.files.keys()].sort()).toEqual(
      [name, 'files/company/ছবি 1.jpg', 'files/photo.jpg'].sort(),
    );
    expect(await listBackups(withS3)).toEqual({ local: [name], offsite: [name] });

    // The test restore works on the copy in S3 and leaves nothing behind.
    expect(await checkNewestBackup(withS3)).toMatchObject({ name });
    const left = await source.query(
      `SELECT 1 FROM pg_database WHERE datname = 'ams_restore_check'`,
    );
    expect(left.rowCount).toBe(0);
    expect(await readdir(withS3.backupDir)).toEqual([name]);

    // The server is lost: no backup folder and no files.
    await rm(withS3.backupDir, { recursive: true });
    await rm(storageDir, { recursive: true });
    await dropRestored();
    const { rows } = await restoreBackup(withS3, await findBackup(withS3, name), RESTORED);
    expect(rows).toBeGreaterThan(100);
    expect(await readFile(path.join(storageDir, 'company/ছবি 1.jpg'), 'utf8')).toBe('second');

    s3.state.refuses = true;
    await expect(runBackup(withS3)).rejects.toThrow(/403 AccessDenied/);
    s3.state.refuses = false;
    s3.files.set(name, s3.files.get(name)!.subarray(0, 500));
    await expect(checkNewestBackup(withS3)).rejects.toThrow();
  } finally {
    await s3.stop();
  }
}, 180_000);
