import { once } from 'node:events';
import { createReadStream, createWriteStream } from 'node:fs';
import { finished, pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import pg from 'pg';
import { from as copyFrom, to as copyTo } from 'pg-copy-streams';

/*
 * File format, compressed with gzip:
 *   -- ams-backup 1
 *   -- migrations ["20261222000000_foundation", ...]
 *   COPY "assets" ("id", "company_id", ...) FROM STDIN
 *   ...rows in the PostgreSQL COPY text format, one per line...
 *   \.
 *   -- end
 * PostgreSQL escapes line breaks and backslashes inside values, so "\." is never a row.
 */
const HEADER = '-- ams-backup 1';
const MIGRATIONS = '-- migrations ';
const END_OF_TABLE = '\\.';
const END_OF_FILE = '-- end';

/** Not company data: the migration tool and the backup itself write these. */
const SKIPPED_TABLES = ['_prisma_migrations', 'backup_logs'];

const quote = pg.escapeIdentifier;

export async function listMigrations(client: pg.Client): Promise<string[]> {
  const { rows } = await client.query<{ migration_name: string }>(
    'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name',
  );
  return rows.map((row) => row.migration_name);
}

async function listTables(client: pg.Client): Promise<{ name: string; columns: string[] }[]> {
  const { rows } = await client.query<{ name: string; columns: string[] }>(
    `SELECT t.table_name AS name, array_agg(c.column_name::text ORDER BY c.ordinal_position) AS columns
     FROM information_schema.tables t
     JOIN information_schema.columns c USING (table_schema, table_name)
     WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
       AND c.is_generated = 'NEVER' AND t.table_name <> ALL($1)
     GROUP BY t.table_name ORDER BY t.table_name`,
    [SKIPPED_TABLES],
  );
  return rows;
}

/** Writes all rows as they were at one moment, while people keep working. */
export async function writeDump(client: pg.Client, file: string): Promise<void> {
  const gzip = createGzip();
  const output = createWriteStream(file, { mode: 0o600 });
  const written = pipeline(gzip, output);
  // A full disk must end the loop below instead of leaving it waiting.
  written.catch((error: Error) => gzip.destroy(error));
  const write = async (chunk: string | Buffer) => {
    if (!gzip.write(chunk)) await once(gzip, 'drain');
  };

  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await write(`${HEADER}\n${MIGRATIONS}${JSON.stringify(await listMigrations(client))}\n`);
    for (const { name, columns } of await listTables(client)) {
      const target = `${quote(name)} (${columns.map(quote).join(', ')})`;
      await write(`COPY ${target} FROM STDIN\n`);
      for await (const chunk of client.query(copyTo(`COPY ${target} TO STDOUT`))) {
        await write(chunk as Buffer);
      }
      await write(`${END_OF_TABLE}\n`);
    }
    await write(`${END_OF_FILE}\n`);
    gzip.end();
    await written;
  } finally {
    await client.query('ROLLBACK');
  }
}

async function* readLines(file: string): AsyncGenerator<string> {
  let rest = '';
  const input = createReadStream(file);
  const gunzip = createGunzip();
  const reading = pipeline(input, gunzip);
  reading.catch(() => undefined); // The loop below throws the same error.
  gunzip.setEncoding('utf8');
  for await (const chunk of gunzip) {
    const lines = (rest + (chunk as string)).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  await reading;
}

interface Section {
  copy: string;
  rows: number;
}

/** Reads the whole file again, so a broken backup is noticed on the day it is made. */
export async function checkDump(
  file: string,
): Promise<{ migrations: string[]; tables: Section[] }> {
  const tables: Section[] = [];
  let migrations: string[] | undefined;
  let current: Section | null = null;
  let isFirst = true;
  let isComplete = false;
  for await (const line of readLines(file)) {
    if (isFirst && line !== HEADER) throw new Error('This is not a backup file of this software.');
    isFirst = false;
    if (current) {
      if (line === END_OF_TABLE) current = null;
      else current.rows++;
    } else if (line.startsWith(MIGRATIONS)) {
      migrations = JSON.parse(line.slice(MIGRATIONS.length)) as string[];
    } else if (line.startsWith('COPY ')) {
      current = { copy: line, rows: 0 };
      tables.push(current);
    } else if (line === END_OF_FILE) {
      isComplete = true;
    }
  }
  if (!migrations || !isComplete) throw new Error('The backup file is not complete.');
  return { migrations, tables };
}

/** Fills a new, migrated database. Everything or nothing is restored. */
export async function loadDump(client: pg.Client, file: string): Promise<void> {
  await client.query('BEGIN');
  try {
    // Tables point at each other, so checks and triggers wait until all rows are back.
    await client.query('SET LOCAL session_replication_role = replica');
    // The migrations already filled this one.
    await client.query('DELETE FROM permissions');
    let target: ReturnType<typeof copyFrom> | null = null;
    for await (const line of readLines(file)) {
      if (!target) {
        if (line.startsWith('COPY ')) target = client.query(copyFrom(line));
      } else if (line === END_OF_TABLE) {
        target.end();
        await finished(target);
        target = null;
      } else if (!target.write(`${line}\n`)) {
        await once(target, 'drain');
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}
