'use client';

import { LOCALES } from '@ams/shared';
import { useLocale } from 'next-intl';
import { Fragment } from 'react';
import { usePreferences } from '@/features/auth/use-session';
import { cn } from '@/lib/cn';
import { LOCALE_NAMES } from '@/lib/locale-names';

export function LanguageLinks() {
  const current = useLocale();
  const savePreferences = usePreferences();
  return (
    <div className="flex justify-center gap-5 text-[15px] text-brand-ink">
      {LOCALES.map((locale, index) => (
        <Fragment key={locale}>
          {index > 0 && <span aria-hidden="true">/</span>}
          <button
            type="button"
            lang={locale}
            aria-pressed={locale === current}
            onClick={() => savePreferences({ locale })}
            className={cn(locale === current && 'font-bold')}
          >
            {LOCALE_NAMES[locale]}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
