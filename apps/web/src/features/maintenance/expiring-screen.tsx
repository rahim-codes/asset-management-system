'use client';

import type { ExpiringRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { DataTable, type Column } from '@/components/ui/data-table';
import { AssetCell } from '@/features/asset-control/asset-cell';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useExpiring } from './maintenance-api';
import { MaintenanceTabs } from './maintenance-tabs';

/** FR-28 */
export function ExpiringScreen() {
  const t = useTranslations('maintenance');
  const ta = useTranslations('assets');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const { data, error } = useExpiring();
  const columns: Column<ExpiringRow>[] = [
    { key: 'asset', header: ta('asset'), render: (row) => <AssetCell {...row} /> },
    { key: 'department', header: tc('department'), render: (row) => row.department },
    { key: 'kind', header: t('whatEnds'), render: ({ kind }) => t(`kinds.${kind}`) },
    {
      key: 'end',
      header: t('endsOn'),
      render: ({ end, daysLeft }) => (
        <span className="whitespace-nowrap">
          <b>{formatDate(end)}</b>
          <span className="block text-sm text-danger-ink">
            {t('daysLeft', { count: daysLeft })}
          </span>
        </span>
      ),
    },
    {
      key: 'supplier',
      header: ta('supplier'),
      render: ({ supplier }) => [supplier?.name, supplier?.phone].filter(Boolean).join(', '),
    },
  ];
  return (
    <>
      <PageHeader
        title={t('tabs.expiring')}
        description={data && t('expiringHint', { days: data.days })}
      />
      <MaintenanceTabs />
      {error ? (
        <Alert>{errorMessage(error)}</Alert>
      ) : (
        <DataTable columns={columns} rows={data?.items} />
      )}
    </>
  );
}
