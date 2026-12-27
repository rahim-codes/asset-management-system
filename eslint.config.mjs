import next from 'eslint-config-next';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const web = 'apps/web/**/*.{ts,tsx}';

export default defineConfig([
  globalIgnores(['**/dist', '**/.next', '**/generated', '**/next-env.d.ts', '.data']),
  tseslint.configs.recommended,
  next.map((config) => ({
    ...config,
    files: [web],
    settings: { ...config.settings, next: { rootDir: 'apps/web' } },
  })),
]);
