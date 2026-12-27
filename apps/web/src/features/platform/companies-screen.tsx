'use client';

import type { CompanyRow } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { TemporaryPasswordDialog } from '@/features/users/temporary-password-dialog';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { BackupWarning } from './backups-screen';
import { COMPANIES_PATH, CompanyForm } from './company-form';

export function CompaniesScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: [COMPANIES_PATH],
    queryFn: () => api<CompanyRow[]>(COMPANIES_PATH),
  });
  const [editing, setEditing] = useState<CompanyRow | 'new' | null>(null);
  const [password, setPassword] = useState<string | null>(null);

  const columns: Column<CompanyRow>[] = [
    {
      key: 'name',
      header: t('companies.name'),
      render: (company) => <span className="font-semibold">{company.name}</span>,
    },
    { key: 'code', header: t('companies.code'), render: (company) => company.code },
    {
      key: 'modules',
      header: t('companies.modules'),
      render: ({ disabledModules }) =>
        disabledModules.length === 0
          ? t('companies.allOn')
          : `${t('companies.off')}: ${disabledModules.map((key) => t(`modules.${key}`)).join(', ')}`,
    },
    {
      key: 'created',
      header: t('companies.created'),
      render: (company) => formatDate(company.createdAt),
    },
    {
      key: 'status',
      header: t('users.status'),
      render: ({ isActive }) => (
        <Badge tone={isActive ? 'good' : 'neutral'}>
          {t(isActive ? 'common.active' : 'common.inactive')}
        </Badge>
      ),
    },
    {
      key: 'edit',
      header: '',
      align: 'right',
      render: (company) => (
        <Button variant="link" size="inline" onClick={() => setEditing(company)}>
          {t('common.edit')}
          <span className="sr-only"> {company.name}</span>
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('companies.title')}
        description={t('companies.hint')}
        actions={<Button onClick={() => setEditing('new')}>{t('companies.add')}</Button>}
      />
      <BackupWarning />
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={data} />}
      {editing && (
        <CompanyForm
          company={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onPassword={(value) => {
            setEditing(null);
            setPassword(value);
          }}
        />
      )}
      {password && (
        <TemporaryPasswordDialog password={password} onClose={() => setPassword(null)} />
      )}
    </>
  );
}
