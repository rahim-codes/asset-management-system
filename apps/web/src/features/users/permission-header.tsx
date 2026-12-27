import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { LinkTabs } from '@/components/ui/tabs';

export function PermissionHeader({ actions }: { actions: ReactNode }) {
  const t = useTranslations('users');
  return (
    <>
      <PageHeader title={t('title')} description={t('hint')} actions={actions} />
      <LinkTabs
        label={t('title')}
        tabs={[
          { href: '/permission', label: t('rolesTab') },
          { href: '/permission/users', label: t('usersTab') },
        ]}
      />
    </>
  );
}
