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
// Nothing listens there, so no test can reach a real phone.
process.env.PUSH_API_URL ??= 'http://127.0.0.1:9/push';
process.env.STORAGE_DIR = path.join(tmpdir(), 'ams-test-storage');
