import type { Locale } from '@ams/shared';
import type en from '../../messages/en.json';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    /** A wrong or missing translation key is now a type error. */
    Messages: typeof en;
  }
}
