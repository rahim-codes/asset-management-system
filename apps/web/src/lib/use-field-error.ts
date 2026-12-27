import { useTranslations } from 'next-intl';
import type { FieldErrors, FieldValues } from 'react-hook-form';

/** Turns a schema error into "fill this in" or "this is not correct". */
export function useFieldError<T extends FieldValues>(errors: FieldErrors<T>, values: () => T) {
  const t = useTranslations('form');
  return (name: keyof T & string) => {
    if (!errors[name]) return undefined;
    const value: unknown = values()[name];
    return value === '' || value === undefined || value === null ? t('required') : t('invalid');
  };
}
