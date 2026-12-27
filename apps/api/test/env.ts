import 'dotenv/config';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Tests never touch the development database.
for (const key of ['DATABASE_URL', 'DATABASE_ADMIN_URL']) {
  const url = new URL(process.env[key]!);
  url.pathname = '/ams_test';
  process.env[key] = url.href;
}
process.env.NODE_ENV = 'test';
process.env.STORAGE_DIR = path.join(tmpdir(), 'ams-test-storage');
