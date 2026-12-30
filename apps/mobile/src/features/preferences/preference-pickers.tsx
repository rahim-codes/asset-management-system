import { LOCALES, THEMES, type PreferencesInput } from '@ams/shared';
import { useTranslations } from 'use-intl';
import { Choice } from '@/components/ui/choice';
import { usePreferences } from './preferences-provider';

const LOCALE_NAMES = { en: 'English', bn: 'বাংলা' };

interface Props {
  onChange: (input: PreferencesInput) => void;
}

export function LanguagePicker({ onChange }: Props) {
  const t = useTranslations('preferences');
  return (
    <Choice
      label={t('language')}
      value={usePreferences().locale}
      options={LOCALES.map((value) => ({ value, label: LOCALE_NAMES[value] }))}
      onChange={(locale) => onChange({ locale })}
    />
  );
}

export function ThemePicker({ onChange }: Props) {
  const t = useTranslations('preferences');
  return (
    <Choice
      label={t('theme')}
      value={usePreferences().theme}
      options={THEMES.map((value) => ({ value, label: t(value) }))}
      onChange={(theme) => onChange({ theme })}
    />
  );
}
