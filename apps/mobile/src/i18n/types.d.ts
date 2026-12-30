import type en from '@ams/messages/en.json';
import type { Locale } from '@ams/shared';

declare module 'use-intl' {
  interface AppConfig {
    Locale: Locale;
    /** A wrong or missing translation key is a type error. */
    Messages: typeof en;
  }
}
