import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import pg from 'pg';
import { copyMissing } from '../common/file-store/file-store.js';
import { connect, listBackups } from './backup.js';
import { filesOf, type BackupConfig } from './config.js';
import { checkDump, listMigrations, loadDump } from './dump.js';

const CHECK_DATABASE = 'ams_restore_check';

/** Finds a backup by its path, by its name in the backup folder, or away from the server. */
export async function findBackup(config: BackupConfig, file: string): Promise<string> {
  const saved = path.join(config.backupDir, path.basename(file));
  const found = [path.resolve(file), saved].find((item) => existsSync(item));
  if (found) return found;
  if (!config.offsite) throw new Error(`There is no file ${file}.`);
  return download(config, path.basename(file), saved);
}

async function download(config: BackupConfig, name: string, target: string): Promise<string> {
  await mkdir(path.dirname(target), { recursive: true });
  const partial = `${target}.partial`;
  try {
    await pipeline(await config.offsite!.open(name), createWriteStream(partial, { mode: 0o600 }));
    await rename(partial, target);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
  return target;
}

/** Restores the newest backup into a database of its own, counts the rows and drops it again. */
export async function checkNewestBackup(
  config: BackupConfig,
): Promise<{ name: string; rows: number }> {
  const { local, offsite } = await listBackups(config);
  const name = (config.offsite ? offsite : local).at(-1);
  if (!name) throw new Error('There is no backup to check.');
  // The copy away from the server is the one that counts when the server is lost.
  const copy = path.join(config.backupDir, `check-${name}`);
  const file = config.offsite
    ? await download(config, name, copy)
    : path.join(config.backupDir, name);
  const server = await connect(config.databaseUrl);
  const drop = () => server.query(`DROP DATABASE IF EXISTS ${CHECK_DATABASE} WITH (FORCE)`);
  try {
    await drop();
    const { rows } = await restoreDatabase(config, file, CHECK_DATABASE);
    return { name, rows };
  } finally {
    await drop().finally(() => server.end());
    await rm(copy, { force: true });
  }
}

/**
 * Restores a backup into a NEW database, so the running one is never touched.
 * Afterwards the settings can point to the new database.
 */
export async function restoreBackup(
  config: BackupConfig,
  file: string,
  databaseName: string,
): Promise<{ rows: number }> {
  const result = await restoreDatabase(config, file, databaseName);
  await copyMissing(filesOf(config), config.storage);
  return result;
}

async function restoreDatabase(
  config: BackupConfig,
  file: string,
  databaseName: string,
): Promise<{ rows: number }> {
  if (!/^[a-z][a-z0-9_]{2,40}$/.test(databaseName)) {
    throw new Error('Use small letters, numbers and _ for the name of the new database.');
  }
  const { migrations, tables } = await checkDump(file);

  const server = await connect(config.databaseUrl);
  try {
    // Fails when the name is already used.
    await server.query(`CREATE DATABASE ${pg.escapeIdentifier(databaseName)}`);
  } finally {
    await server.end();
  }

  const url = new URL(config.databaseUrl);
  url.pathname = `/${databaseName}`;
  execFileSync(
    process.execPath,
    [path.resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    {
      stdio: 'pipe',
      env: { ...process.env, DATABASE_ADMIN_URL: url.href },
    },
  );

  const client = await connect(url.href);
  try {
    const known = new Set(await listMigrations(client));
    if (migrations.some((name) => !known.has(name))) {
      throw new Error('The backup was made by a newer version of this software. Update it first.');
    }
    await loadDump(client, file);
    for (const { copy, rows } of tables) {
      const table = /^COPY ("[^"]+")/.exec(copy)![1]!;
      const result = await client.query(`SELECT count(*)::int AS rows FROM ${table}`);
      if (result.rows[0].rows !== rows) throw new Error(`Rows are missing in ${table}.`);
    }
  } finally {
    await client.end();
  }
  return { rows: tables.reduce((sum, table) => sum + table.rows, 0) };
}
