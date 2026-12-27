import { MASTER_RESOURCES } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { LinkTabs } from '@/components/ui/tabs';

export function SetupTabs() {
  const t = useTranslations('setup');
  const tAudit = useTranslations('audit');
  const sections = [...MASTER_RESOURCES, 'budgets', 'rules'] as const;
  return (
    <LinkTabs
      label={t('title')}
      tabs={[
        ...sections.map((key) => ({ href: `/setup/${key}`, label: t(`sections.${key}`) })),
        { href: '/setup/audit', label: tAudit('tab') },
      ]}
    />
  );
}
