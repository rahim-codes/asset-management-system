import { useTranslations } from 'next-intl';
import { LinkTabs } from '@/components/ui/tabs';

export function TransferTabs() {
  const t = useTranslations('transfer');
  return (
    <LinkTabs
      label={t('title')}
      tabs={[
        { href: '/transfer', label: t('tabs.transfers') },
        { href: '/transfer/standby', label: t('tabs.standby') },
        { href: '/transfer/clearance', label: t('tabs.clearance') },
      ]}
    />
  );
}
