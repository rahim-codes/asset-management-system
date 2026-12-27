// Runs apart from the API, because it needs the owner of the database.
//   now                          one backup
//   daily                        stays open and makes one every day
//   list                         shows all backups
//   check                        restores the newest one into a temporary database
//   restore <file> <database>    puts a backup into a new database
import path from 'node:path';
import { isBackupDue, listBackups, logFailure, runBackup } from './backup.js';
import { config } from './config.js';
import { checkNewestBackup, findBackup, restoreBackup } from './restore.js';

const CHECK_EVERY_MS = 60 * 60 * 1000;

async function now() {
  const file = await runBackup(config);
  console.log(file ? `Backup saved: ${file}` : 'Another backup is running.');
}

async function list() {
  const { local, offsite } = await listBackups(config);
  console.log(['On this server:', ...local].join('\n'));
  if (config.offsite) console.log(['Away from this server:', ...offsite].join('\n'));
}

async function check() {
  const { name, rows } = await checkNewestBackup(config);
  console.log(`${name} can be restored: ${rows} rows.`);
}

async function monthlyCheck() {
  if (new Date().getUTCDate() !== 1) return;
  try {
    await check();
  } catch (error) {
    await logFailure(config, `Test restore: ${error instanceof Error ? error.message : error}`);
    throw error;
  }
}

/** A failed backup is tried again an hour later. The Platform Admin sees each failure. */
async function daily() {
  for (;;) {
    try {
      if (await isBackupDue(config)) {
        await now();
        await monthlyCheck();
      }
    } catch (error) {
      console.error('Backup failed:', error instanceof Error ? error.message : error);
    }
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
  }
}

async function restore() {
  const [file, databaseName] = process.argv.slice(3);
  if (!file || !databaseName) throw new Error('Usage: db:restore <backup file> <new database>');
  // pnpm changes the folder to apps/api. The person typed the path from their own.
  const fullPath = path.resolve(process.env.INIT_CWD ?? '.', file);
  const { rows } = await restoreBackup(config, await findBackup(config, fullPath), databaseName);
  console.log(`Restored ${rows} rows into the new database "${databaseName}".`);
}

const commands: Record<string, () => Promise<void>> = { now, daily, list, check, restore };
const command = commands[process.argv[2] ?? ''];
if (!command) {
  console.error('Usage: now | daily | list | check | restore <file> <database>');
  process.exit(1);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
