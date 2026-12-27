import './env.js';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';

/** Rebuilds the test database from the real migrations. */
export async function setup() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  await client.end();

  const prismaCli = path.resolve('node_modules/prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { stdio: 'pipe' });
}
