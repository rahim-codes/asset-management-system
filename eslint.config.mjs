import next from 'eslint-config-next';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const mobile = 'apps/mobile/**/*.{ts,tsx}';
const web = 'apps/web/**/*.{ts,tsx}';

export default defineConfig([
  globalIgnores(['**/dist', '**/.next', '**/generated', '**/.expo', '**/next-env.d.ts', '.data']),
  tseslint.configs.recommended,
  { ...reactHooks.configs.flat.recommended, files: [mobile] },
  {
    files: [mobile],
    rules: {
      // The phone's bundler keeps everything a package index names, used or not.
      'no-restricted-imports': [
        'error',
        { name: 'lucide-react-native', message: "Use 'lucide-react-native/icons/<name>'." },
        { name: '@expo-google-fonts/anek-bangla', message: 'Import one weight only.' },
      ],
    },
  },
  next.map((config) => ({
    ...config,
    files: [web],
    settings: { ...config.settings, next: { rootDir: 'apps/web' } },
  })),
]);
