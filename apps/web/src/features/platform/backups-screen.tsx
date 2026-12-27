'use client';

import type { BackupOverview, BackupRow } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/ui/data-table';
import { api } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';

const TONES = { SUCCESS: 'good', FAILED: 'warn', RUNNING: 'neutral' } as const;

const useBackups = () =>
  useQuery({
    queryKey: ['/platform/backups'],
    queryFn: () => api<BackupOverview>('/platform/backups'),
  });

const formatSize = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

/** Shows nothing while the backups are fine. */
export function BackupWarning() {
  const t = useTranslations('backups');
  const { data } = useBackups();
  return data?.isLate ? (
    <div className="mb-5">
      <Alert>{t('late')}</Alert>
    </div>
  ) : null;
}

export function BackupsScreen() {
  const t = useTranslations('backups');
  const errorMessage = useErrorMessage();
  const { data, error } = useBackups();
  const columns: Column<BackupRow>[] = [
    { key: 'started', header: t('started'), render: (row) => formatDateTime(row.startedAt) },
    {
      key: 'took',
      header: t('took'),
      render: ({ startedAt, finishedAt }) =>
        finishedAt &&
        t('seconds', {
          count: Math.max(1, Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000)),
        }),
    },
    {
      key: 'size',
      header: t('size'),
      align: 'right',
      render: ({ sizeBytes }) => sizeBytes !== null && formatSize(sizeBytes),
    },
    {
      key: 'status',
      header: t('status'),
      render: ({ status }) => <Badge tone={TONES[status]}>{t(status)}</Badge>,
    },
    { key: 'problem', header: t('problem'), render: (row) => row.errorMessage },
  ];
  return (
    <>
      <PageHeader title={t('title')} description={t('hint')} />
      <BackupWarning />
      {error ? (
        <Alert>{errorMessage(error)}</Alert>
      ) : (
        <DataTable columns={columns} rows={data?.items} />
      )}
    </>
  );
}
