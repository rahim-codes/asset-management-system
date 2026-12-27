// First-time setup: creates apps/api/.env with fresh secrets. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const apiDir = path.resolve(import.meta.dirname, '../apps/api');
const target = path.join(apiDir, '.env');

if (existsSync(target)) {
  console.log('apps/api/.env already exists, nothing changed.');
} else {
  const secret = (bytes, encoding) => randomBytes(bytes).toString(encoding);
  const ownerPassword = secret(18, 'hex');
  const appPassword = secret(18, 'hex');
  const values = {
    DATABASE_ADMIN_URL: `postgresql://postgres:${ownerPassword}@127.0.0.1:5433/ams_dev`,
    DATABASE_URL: `postgresql://asset_app:${appPassword}@127.0.0.1:5433/ams_dev`,
    JWT_SECRET: secret(48, 'base64url'),
    ENCRYPTION_KEY: secret(32, 'base64'),
    SEED_PASSWORD: `Demo-${secret(6, 'hex')}`,
  };
  const env = readFileSync(path.join(apiDir, '.env.example'), 'utf8').replace(
    /^([A-Z_]+)=.*$/gm,
    (line, key) => (key in values ? `${key}=${values[key]}` : line),
  );
  writeFileSync(target, env, { mode: 0o600 });
  console.log('Created apps/api/.env with new secrets.');
}
