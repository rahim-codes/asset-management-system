import { APP_TIME_ZONE } from '@ams/shared';
import type en from '../../messages/en.json';
import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, parseLocale } from '@/lib/preferences';

export default getRequestConfig(async () => {
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const messages = (await import(`../../messages/${locale}.json`)) as { default: typeof en };
  return { locale, timeZone: APP_TIME_ZONE, messages: messages.default };
});
