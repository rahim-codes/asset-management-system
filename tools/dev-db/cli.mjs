// Runs a real PostgreSQL for local development, so Docker is not needed on a developer PC.
// Production uses its own PostgreSQL server.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DATA_DIR = path.join(ROOT, '.data', 'postgres');
const LOG_FILE = path.join(ROOT, '.data', 'postgres.log');
const DATABASES = ['ams_dev', 'ams_test'];

function loadEnv() {
  const file = path.join(ROOT, 'apps/api/.env');
  if (!existsSync(file)) throw new Error('apps/api/.env is missing. Run "pnpm run setup" first.');
  process.loadEnvFile(file);
  return {
    owner: new URL(process.env.DATABASE_ADMIN_URL),
    app: new URL(process.env.DATABASE_URL),
  };
}

async function binaries() {
  const platform = process.platform === 'win32' ? 'windows' : process.platform;
  return import(`@embedded-postgres/${platform}-${process.arch}`);
}

function run(file, args, options = {}) {
  // stdio must stay detached, or the server keeps this terminal open after pg_ctl returns.
  const result = spawnSync(file, args, { stdio: 'ignore', windowsHide: true, ...options });
  if (result.error) throw result.error;
  return result.status;
}

async function start() {
  const { owner, app } = loadEnv();
  const { initdb, pg_ctl } = await binaries();

  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    mkdirSync(path.dirname(DATA_DIR), { recursive: true });
    const passwordFile = path.join(ROOT, '.data', 'pw.tmp');
    writeFileSync(passwordFile, decodeURIComponent(owner.password), { mode: 0o600 });
    try {
      const status = run(initdb, [
        `--pgdata=${DATA_DIR}`,
        `--username=${owner.username}`,
        `--pwfile=${passwordFile}`,
        '--auth=scram-sha-256',
        '--encoding=UTF8',
        '--locale=C',
      ]);
      if (status !== 0) throw new Error(`initdb failed with code ${status}`);
    } finally {
      rmSync(passwordFile, { force: true });
    }
  }

  if (run(pg_ctl, ['status', '-D', DATA_DIR]) !== 0) {
    const status = run(pg_ctl, [
      'start',
      '-w',
      '-t',
      '30',
      '-D',
      DATA_DIR,
      '-l',
      LOG_FILE,
      '-o',
      `-p ${owner.port} -c listen_addresses=127.0.0.1`,
    ]);
    if (status !== 0) throw new Error(`PostgreSQL did not start. See ${LOG_FILE}`);
  }

  await prepareDatabases(owner, app);
  console.log(`PostgreSQL is running on port ${owner.port}.`);
}

/** Creates the databases and the restricted login role the API connects with. */
async function prepareDatabases(owner, app) {
  const adminUrl = new URL(owner);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: adminUrl.href });
  await client.connect();
  try {
    const role = client.escapeIdentifier(app.username);
    const { rowCount } = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [
      app.username,
    ]);
    if (!rowCount) await client.query(`CREATE ROLE ${role}`);
    await client.query(
      `ALTER ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD ${client.escapeLiteral(decodeURIComponent(app.password))}`,
    );
    for (const name of DATABASES) {
      const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
      if (!found.rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    }
  } finally {
    await client.end();
  }
}

async function stop() {
  const { pg_ctl } = await binaries();
  run(pg_ctl, ['stop', '-w', '-m', 'fast', '-D', DATA_DIR]);
  console.log('PostgreSQL stopped.');
}

const commands = { start, stop };
const command = commands[process.argv[2]];
if (!command) {
  console.error('Usage: cli.mjs start|stop');
  process.exit(1);
}
await command();
