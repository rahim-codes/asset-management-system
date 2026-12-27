import { useTranslations } from 'next-intl';

export function Logo() {
  const t = useTranslations('app');
  return (
    <span className="flex items-center gap-2.5 text-lg font-bold text-white">
      <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
        <path d="M6 0h19a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H6l-6-5.5v-9z" fill="currentColor" />
        <circle cx="7" cy="10" r="1.8" className="fill-panel" />
        <path
          d="M12 5.5v9M15.5 5.5v9M19 5.5v9M22.5 5.5v9"
          className="stroke-panel"
          strokeWidth="2"
        />
      </svg>
      {t('name')}
    </span>
  );
}
