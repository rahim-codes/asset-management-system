import { useTranslations } from 'next-intl';
import { LinkTabs } from '@/components/ui/tabs';

export function MaintenanceTabs() {
  const t = useTranslations('maintenance');
  return (
    <LinkTabs
      label={t('title')}
      tabs={[
        { href: '/maintenance', label: t('tabs.schedules') },
        { href: '/maintenance/expiring', label: t('tabs.expiring') },
      ]}
    />
  );
}
