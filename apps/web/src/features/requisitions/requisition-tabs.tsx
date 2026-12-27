import { useTranslations } from 'next-intl';
import { LinkTabs } from '@/components/ui/tabs';

export function RequisitionTabs() {
  const t = useTranslations('requisition');
  return (
    <LinkTabs
      label={t('title')}
      tabs={[
        { href: '/requisition', label: t('tabs.requests') },
        { href: '/requisition/loans', label: t('tabs.loans') },
      ]}
    />
  );
}
