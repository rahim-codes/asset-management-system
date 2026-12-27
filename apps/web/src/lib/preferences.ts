import {
  DEFAULT_LOCALE,
  DEFAULT_THEME,
  LOCALES,
  THEMES,
  type Locale,
  type Theme,
} from '@ams/shared';

// The server reads these cookies, so the first paint already has the right language and theme.
export const LOCALE_COOKIE = 'ams_locale';
export const THEME_COOKIE = 'ams_theme';
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export const parseLocale = (value: string | undefined): Locale =>
  LOCALES.find((locale) => locale === value) ?? DEFAULT_LOCALE;

export const parseTheme = (value: string | undefined): Theme =>
  THEMES.find((theme) => theme === value) ?? DEFAULT_THEME;

const writeCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
};

export const saveLocaleCookie = (locale: Locale) => writeCookie(LOCALE_COOKIE, locale);

export function applyTheme(theme: Theme) {
  writeCookie(THEME_COOKIE, theme);
  document.documentElement.dataset.theme = theme;
}
