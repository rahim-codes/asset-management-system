import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/** Prisma gives up after 5 seconds, which is too soon for a busy computer. */
function withPatience(value: string | undefined): string {
  if (!value) return '';
  const url = new URL(value);
  url.searchParams.set('connect_timeout', '60');
  return url.href;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Optional here so "prisma generate" also works in CI, where there is no database.
  datasource: { url: withPatience(process.env.DATABASE_ADMIN_URL) },
});
